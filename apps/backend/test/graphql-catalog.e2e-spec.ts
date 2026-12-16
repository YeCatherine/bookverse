import { INestApplication } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as request from 'supertest';
import { DataSource, Repository } from 'typeorm';
import { Author } from '../src/author/entities/author.entity';
import { createTestApp } from './support/create-test-app';
import { resetDatabase } from './support/reset-database';

interface GqlResponse<T> {
  data?: T;
  errors?: Array<{ message: string; extensions?: { code?: string } }>;
}

describe('GraphQL catalog (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let authorIds: number[];
  let bookIds: number[];

  const gql = async <T>(
    query: string,
    variables: Record<string, unknown> = {},
  ): Promise<GqlResponse<T>> =>
    (
      await request(app.getHttpServer())
        .post('/graphql')
        .send({ query, variables })
        .expect('Content-Type', /json/)
    ).body;

  const BOOKS = `
    query Books($first: Int, $after: String) {
      books(first: $first, after: $after) {
        totalCount
        pageInfo { hasNextPage endCursor }
        edges { cursor node { id title pageCount releaseDate author { id firstName lastName } } }
      }
    }`;

  type BooksPage = {
    books: {
      totalCount: number;
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
      edges: Array<{
        cursor: string;
        node: {
          id: number;
          title: string;
          pageCount: number;
          releaseDate: string;
          author: { id: number; firstName: string; lastName: string } | null;
        };
      }>;
    };
  };

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(DataSource);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    authorIds = [];
    for (const [firstName, lastName] of [
      ['Elise', 'Rowan'],
      ['Marin', 'Ellery'],
      ['Lena', 'Voss'],
    ]) {
      const res = await request(app.getHttpServer())
        .post('/author')
        .send({ firstName, lastName })
        .expect(201);
      authorIds.push(res.body.id);
    }
    bookIds = [];
    for (let i = 0; i < 7; i++) {
      const res = await request(app.getHttpServer())
        .post('/book')
        .send({
          title: `Volume ${i + 1}`,
          authorId: authorIds[i % 3],
          pageCount: 100 + i,
          releaseDate: `2023-04-1${i}`,
        })
        .expect(201);
      bookIds.push(res.body.id);
    }
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    await app.close();
  });

  it('walks every book once, in id order, with cursor pagination', async () => {
    const seen: number[] = [];
    let after: string | null = null;
    let pages = 0;
    for (;;) {
      const { data, errors } = await gql<BooksPage>(BOOKS, { first: 3, after });
      expect(errors).toBeUndefined();
      const page = data!.books;
      expect(page.totalCount).toBe(7);
      seen.push(...page.edges.map((e) => e.node.id));
      pages += 1;
      expect(page.pageInfo.endCursor).toBe(page.edges.at(-1)?.cursor ?? null);
      if (!page.pageInfo.hasNextPage) break;
      after = page.pageInfo.endCursor;
    }
    expect(pages).toBe(3);
    expect(seen).toEqual(bookIds);
  });

  it('returns typed fields and each book with its author', async () => {
    const { data, errors } = await gql<BooksPage>(BOOKS, { first: 2 });
    expect(errors).toBeUndefined();
    expect(data!.books.edges.map((e) => e.node)).toEqual([
      {
        id: bookIds[0],
        title: 'Volume 1',
        pageCount: 100,
        releaseDate: '2023-04-10',
        author: { id: authorIds[0], firstName: 'Elise', lastName: 'Rowan' },
      },
      {
        id: bookIds[1],
        title: 'Volume 2',
        pageCount: 101,
        releaseDate: '2023-04-11',
        author: { id: authorIds[1], firstName: 'Marin', lastName: 'Ellery' },
      },
    ]);
  });

  it('loads the authors of a page in one batched query', async () => {
    const authors = app.get<Repository<Author>>(getRepositoryToken(Author));
    const findBy = jest.spyOn(authors, 'findBy');

    const { data, errors } = await gql<BooksPage>(BOOKS, { first: 7 });

    expect(errors).toBeUndefined();
    expect(data!.books.edges).toHaveLength(7);
    expect(findBy).toHaveBeenCalledTimes(1);
    expect(data!.books.edges.map((e) => e.node.author?.id)).toEqual(
      bookIds.map((_, i) => authorIds[i % 3]),
    );
  });

  it('returns a null author for a book without one', async () => {
    await db.query('UPDATE book SET authorId = NULL WHERE id = ?', [
      bookIds[0],
    ]);
    const { data, errors } = await gql<BooksPage>(BOOKS, { first: 1 });
    expect(errors).toBeUndefined();
    expect(data!.books.edges[0].node.author).toBeNull();
  });

  it('finds one book by id, or null', async () => {
    const BOOK = `query Book($id: Int!) { book(id: $id) { title author { lastName } } }`;
    expect((await gql(BOOK, { id: bookIds[2] })).data).toEqual({
      book: { title: 'Volume 3', author: { lastName: 'Voss' } },
    });
    expect(await gql(BOOK, { id: 424242 })).toEqual({ data: { book: null } });
  });

  it.each([
    ['a malformed cursor', { first: 2, after: 'not-a-cursor' }],
    ['a cursor for another type', { first: 2, after: 'YXV0aG9yOjE' }],
    ['first = 0', { first: 0 }],
    ['first > 100', { first: 101 }],
  ])('rejects %s as a client error', async (_name, variables) => {
    const { data, errors } = await gql(BOOKS, variables);
    expect(data).toBeFalsy();
    expect(errors).toHaveLength(1);
    // A readable reason, and no stack trace or exception details.
    expect(errors?.[0].extensions).toEqual({ code: 'BAD_USER_INPUT' });
    expect(errors?.[0].message).toMatch(/cursor|first/);
  });

  it('refuses cross-site style GET queries (CSRF prevention)', async () => {
    await request(app.getHttpServer())
      .get('/graphql')
      .query({ query: '{ books { totalCount } }' })
      .expect(400);
  });
});
