import {
  INestApplication,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as request from 'supertest';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import { Author } from '../src/author/entities/author.entity';
import { Book } from '../src/book/entities/book.entity';
import { createTestApp } from './support/create-test-app';
import { resetDatabase } from './support/reset-database';
import { asEditor } from './support/accounts';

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
        .set(asEditor())
        .send({ firstName, lastName })
        .expect(201);
      authorIds.push(res.body.id);
    }
    bookIds = [];
    for (let i = 0; i < 7; i++) {
      const res = await request(app.getHttpServer())
        .post('/book')
        .set(asEditor())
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

  it('ends exactly on a page boundary without promising more', async () => {
    // 7 books: a page of 7 is all of them, a page of 6 is not.
    const all = await gql<BooksPage>(BOOKS, { first: 7 });
    expect(all.data!.books.edges).toHaveLength(7);
    expect(all.data!.books.pageInfo.hasNextPage).toBe(false);
    const six = await gql<BooksPage>(BOOKS, { first: 6 });
    expect(six.data!.books.pageInfo.hasNextPage).toBe(true);

    // The last page of 3 + 3 + 1 ends exactly too: 3 + 4 with first 4.
    const head = await gql<BooksPage>(BOOKS, { first: 3 });
    const tail = await gql<BooksPage>(BOOKS, {
      first: 4,
      after: head.data!.books.pageInfo.endCursor,
    });
    expect(tail.data!.books.edges).toHaveLength(4);
    expect(tail.data!.books.pageInfo.hasNextPage).toBe(false);

    const authors = await gql<{
      authors: { pageInfo: { hasNextPage: boolean } };
    }>('{ authors(first: 3) { pageInfo { hasNextPage } } }');
    expect(authors.data!.authors.pageInfo.hasNextPage).toBe(false);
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

  describe('internal failures', () => {
    // What mysql2 reports when a table is missing: the message names the
    // schema and table, which clients must never see.
    const tableMissing = () =>
      new QueryFailedError(
        'SELECT 1',
        [],
        Object.assign(
          new Error("Table 'bookverse_test.author' doesn't exist"),
          {
            code: 'ER_NO_SUCH_TABLE',
          },
        ),
      );
    const MASKED = {
      message: 'Internal server error',
      extensions: { code: 'INTERNAL_SERVER_ERROR' },
    };

    it('masks a failing top-level query and logs the cause', async () => {
      const authors = app.get<Repository<Author>>(getRepositoryToken(Author));
      jest.spyOn(authors, 'count').mockRejectedValue(tableMissing());
      const logged = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);

      const res = await request(app.getHttpServer())
        .post('/graphql')
        .send({ query: '{ authors { totalCount } }' });

      expect(res.text).not.toMatch(/ER_NO_SUCH_TABLE|bookverse_test|SELECT/);
      expect(res.body.data).toBeNull();
      expect(res.body.errors).toEqual([
        expect.objectContaining({ ...MASKED, path: ['authors'] }),
      ]);
      expect(Object.keys(res.body.errors[0]).sort()).toEqual([
        'extensions',
        'locations',
        'message',
        'path',
      ]);
      // The real cause stays in the server log.
      expect(logged).toHaveBeenCalledWith(
        expect.stringContaining("Table 'bookverse_test.author' doesn't exist"),
        expect.anything(),
      );
    });

    it('masks a failing nested field (Book.author) but keeps the rest', async () => {
      const authors = app.get<Repository<Author>>(getRepositoryToken(Author));
      jest.spyOn(authors, 'findBy').mockRejectedValue(tableMissing());
      jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

      const res = await request(app.getHttpServer()).post('/graphql').send({
        query: '{ books(first: 1) { edges { node { title author { id } } } } }',
      });

      expect(res.text).not.toMatch(/ER_NO_SUCH_TABLE|bookverse_test/);
      expect(res.body.data.books.edges[0].node).toEqual({
        title: 'Volume 1',
        author: null,
      });
      expect(res.body.errors).toEqual([
        expect.objectContaining({
          ...MASKED,
          path: ['books', 'edges', 0, 'node', 'author'],
        }),
      ]);
    });

    it('masks a server-side HttpException (5xx) as well', async () => {
      const authors = app.get<Repository<Author>>(getRepositoryToken(Author));
      jest
        .spyOn(authors, 'count')
        .mockRejectedValue(
          new InternalServerErrorException('pool exhausted on db-primary-2'),
        );
      jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

      const res = await request(app.getHttpServer())
        .post('/graphql')
        .send({ query: '{ authors { totalCount } }' });

      expect(res.text).not.toMatch(/pool exhausted|db-primary/);
      expect(res.body.errors).toEqual([expect.objectContaining(MASKED)]);
    });

    it('still explains query mistakes to the client', async () => {
      const res = await request(app.getHttpServer())
        .post('/graphql')
        .send({ query: '{ books { nope } }' });
      expect(res.body.errors[0].message).toMatch(/nope/);
      expect(res.body.errors[0].extensions.code).toBe(
        'GRAPHQL_VALIDATION_FAILED',
      );
    });
  });

  it('refuses cross-site style GET queries (CSRF prevention)', async () => {
    await request(app.getHttpServer())
      .get('/graphql')
      .query({ query: '{ books { totalCount } }' })
      .expect(400);
  });

  describe('authors', () => {
    const AUTHORS = `
      query Authors($first: Int, $after: String) {
        authors(first: $first, after: $after) {
          totalCount
          pageInfo { hasNextPage endCursor }
          edges { node { id lastName books(first: 3) { edges { node { title } } } } }
        }
      }`;
    type AuthorsPage = {
      authors: {
        totalCount: number;
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
        edges: Array<{
          node: {
            id: number;
            lastName: string;
            books: { edges: { node: { title: string } }[] };
          };
        }>;
      };
    };

    it('pages through authors with their books, batched', async () => {
      const books = app.get<Repository<Book>>(getRepositoryToken(Book));
      const sql = jest.spyOn(books, 'query');

      const first = await gql<AuthorsPage>(AUTHORS, { first: 2 });
      expect(first.errors).toBeUndefined();
      expect(first.data!.authors.totalCount).toBe(3);
      expect(first.data!.authors.pageInfo.hasNextPage).toBe(true);
      expect(
        first.data!.authors.edges.map(({ node }) => ({
          ...node,
          books: node.books.edges.map((e) => e.node),
        })),
      ).toEqual([
        {
          id: authorIds[0],
          lastName: 'Rowan',
          books: [
            { title: 'Volume 1' },
            { title: 'Volume 4' },
            { title: 'Volume 7' },
          ],
        },
        {
          id: authorIds[1],
          lastName: 'Ellery',
          books: [{ title: 'Volume 2' }, { title: 'Volume 5' }],
        },
      ]);
      // Both authors' books came from one page query and one count.
      expect(sql).toHaveBeenCalledTimes(2);

      const rest = await gql<AuthorsPage>(AUTHORS, {
        first: 2,
        after: first.data!.authors.pageInfo.endCursor,
      });
      expect(rest.data!.authors.edges.map((e) => e.node.lastName)).toEqual([
        'Voss',
      ]);
      expect(rest.data!.authors.pageInfo.hasNextPage).toBe(false);
    });

    it('rejects a book cursor for authors', async () => {
      const page = await gql<BooksPage>(BOOKS, { first: 1 });
      const { errors } = await gql(AUTHORS, {
        after: page.data!.books.pageInfo.endCursor,
      });
      expect(errors?.[0].extensions).toEqual({ code: 'BAD_USER_INPUT' });
    });

    it('finds one author by id, or null', async () => {
      const AUTHOR = `query Author($id: Int!) { author(id: $id) { firstName books { edges { node { title } } } } }`;
      expect((await gql(AUTHOR, { id: authorIds[2] })).data).toEqual({
        author: {
          firstName: 'Lena',
          books: {
            edges: [
              { node: { title: 'Volume 3' } },
              { node: { title: 'Volume 6' } },
            ],
          },
        },
      });
      expect(await gql(AUTHOR, { id: 424242 })).toEqual({
        data: { author: null },
      });
    });
  });
});
