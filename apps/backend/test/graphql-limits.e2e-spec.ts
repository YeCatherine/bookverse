import { INestApplication } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as request from 'supertest';
import { Repository } from 'typeorm';
import { Author } from '../src/author/entities/author.entity';
import { Book } from '../src/book/entities/book.entity';
import { createTestApp } from './support/create-test-app';
import { resetDatabase } from './support/reset-database';
import { asEditor } from './support/accounts';

/**
 * Author.books is a connection like every other list, and a query is
 * refused before it runs when it nests too deep or would fetch too much.
 */
describe('GraphQL query limits (e2e)', () => {
  let app: INestApplication;
  let authorIds: number[];
  let bookIds: number[];

  const post = (query: string, variables: Record<string, unknown> = {}) =>
    request(app.getHttpServer()).post('/graphql').send({ query, variables });

  beforeAll(async () => {
    app = await createTestApp();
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

  describe('Author.books', () => {
    const AUTHOR_BOOKS = `
      query AuthorBooks($id: Int!, $first: Int, $after: String) {
        author(id: $id) {
          books(first: $first, after: $after) {
            totalCount
            pageInfo { hasNextPage endCursor }
            edges { node { id title } }
          }
        }
      }`;
    type AuthorBooks = {
      author: {
        books: {
          totalCount: number;
          pageInfo: { hasNextPage: boolean; endCursor: string | null };
          edges: { node: { id: number; title: string } }[];
        };
      };
    };

    it('pages through one author’s books with a cursor', async () => {
      const first = await post(AUTHOR_BOOKS, { id: authorIds[0], first: 2 });
      expect(first.body.errors).toBeUndefined();
      const page1 = (first.body.data as AuthorBooks).author.books;
      expect(page1.totalCount).toBe(3);
      expect(page1.edges.map((e) => e.node.title)).toEqual([
        'Volume 1',
        'Volume 4',
      ]);
      expect(page1.pageInfo.hasNextPage).toBe(true);

      const next = await post(AUTHOR_BOOKS, {
        id: authorIds[0],
        first: 2,
        after: page1.pageInfo.endCursor,
      });
      const page2 = (next.body.data as AuthorBooks).author.books;
      expect(page2.edges.map((e) => e.node.title)).toEqual(['Volume 7']);
      expect(page2.pageInfo).toEqual({
        hasNextPage: false,
        endCursor: page2.edges[0] && expect.any(String),
      });
      expect(page2.totalCount).toBe(3);
    });

    it('ends exactly on a page boundary without promising more', async () => {
      // Rowan has 3 books: a page of 3 is the whole list.
      const res = await post(AUTHOR_BOOKS, { id: authorIds[0], first: 3 });
      const page = (res.body.data as AuthorBooks).author.books;
      expect(page.edges).toHaveLength(3);
      expect(page.pageInfo.hasNextPage).toBe(false);
    });

    it('caps the page size like the top-level lists', async () => {
      for (const first of [0, 101]) {
        const res = await post(AUTHOR_BOOKS, { id: authorIds[0], first });
        expect(res.body.errors?.[0].extensions).toEqual({
          code: 'BAD_USER_INPUT',
        });
        expect(res.body.errors?.[0].message).toMatch(/first/);
      }
    });

    it('rejects an author cursor for an author’s books', async () => {
      const authors = await post(
        '{ authors(first: 1) { pageInfo { endCursor } } }',
      );
      const res = await post(AUTHOR_BOOKS, {
        id: authorIds[0],
        after: authors.body.data.authors.pageInfo.endCursor,
      });
      expect(res.body.errors?.[0].extensions).toEqual({
        code: 'BAD_USER_INPUT',
      });
    });

    type AuthorWithBooks = {
      lastName: string;
      books: {
        totalCount: number;
        pageInfo: { hasNextPage: boolean };
        edges: { node: { title: string } }[];
      };
    };

    it('loads a page of several authors’ books with one query plus one count', async () => {
      const books = app.get<Repository<Book>>(getRepositoryToken(Book));
      const sql = jest.spyOn(books, 'query');

      const res = await post(`{
        authors(first: 3) { edges { node {
          lastName
          books(first: 2) { totalCount pageInfo { hasNextPage } edges { node { title } } }
        } } }
      }`);

      expect(res.body.errors).toBeUndefined();
      expect(
        res.body.data.authors.edges.map(
          ({ node }: { node: AuthorWithBooks }) => [
            node.lastName,
            node.books.totalCount,
            node.books.pageInfo.hasNextPage,
            node.books.edges.map(
              (e: { node: { title: string } }) => e.node.title,
            ),
          ],
        ),
      ).toEqual([
        ['Rowan', 3, true, ['Volume 1', 'Volume 4']],
        ['Ellery', 2, false, ['Volume 2', 'Volume 5']],
        ['Voss', 2, false, ['Volume 3', 'Volume 6']],
      ]);
      // Three authors' pages from one windowed query, totals from one count.
      expect(sql).toHaveBeenCalledTimes(2);
    });

    it('sees a book added through REST in the next request', async () => {
      const AUTHOR = `query A($id: Int!) { author(id: $id) { books(first: 10) { totalCount edges { node { title } } } } }`;
      const before = await post(AUTHOR, { id: authorIds[2] });
      expect(before.body.data.author.books.totalCount).toBe(2);

      await request(app.getHttpServer())
        .post('/book')
        .set(asEditor())
        .send({
          title: 'Volume 8',
          authorId: authorIds[2],
          pageCount: 120,
          releaseDate: '2024-01-02',
        })
        .expect(201);

      const after = await post(AUTHOR, { id: authorIds[2] });
      expect(after.body.data.author.books.totalCount).toBe(3);
      expect(
        after.body.data.author.books.edges.map(
          (e: { node: { title: string } }) => e.node.title,
        ),
      ).toEqual(['Volume 3', 'Volume 6', 'Volume 8']);
    });
  });

  describe('limits', () => {
    const TOO_COMPLEX = 'QUERY_TOO_COMPLEX';

    it('refuses the books ↔ author cycle before running it', async () => {
      const authors = app.get<Repository<Author>>(getRepositoryToken(Author));
      const ran = jest.spyOn(authors, 'createQueryBuilder');

      // QA-5's probe, as deep as the cycle goes in two hops.
      const res = await post(`{
        authors(first: 100) { edges { node {
          books(first: 100) { edges { node {
            author { books(first: 100) { edges { node { title } } } }
          } } }
        } } }
      }`);

      expect(res.status).toBe(400);
      expect(res.body.data).toBeUndefined();
      expect(res.body.errors).toHaveLength(1);
      expect(res.body.errors[0].extensions).toEqual({ code: TOO_COMPLEX });
      expect(res.body.errors[0].message).toMatch(/11 fields deep.*limit is 7/);
      expect(ran).not.toHaveBeenCalled();
    });

    it('counts fields reached through fragments', async () => {
      const res = await post(`
        query { author(id: 1) { ...Deep } }
        fragment Deep on Author { books { edges { node { author { books { edges { node { id } } } } } } } }
      `);
      expect(res.status).toBe(400);
      expect(res.body.errors[0].extensions).toEqual({ code: TOO_COMPLEX });
    });

    it('refuses a shallow query that would fetch too many rows', async () => {
      // Depth 7 is allowed, but 100 authors × 100 books is 20,000 objects.
      const WIDE = `query Wide($n: Int!) {
        authors(first: $n) { edges { node {
          books(first: $n) { edges { node { title } } }
        } } }
      }`;
      const res = await post(WIDE, { n: 100 });
      expect(res.status).toBe(400);
      expect(res.body.errors[0].extensions).toEqual({ code: TOO_COMPLEX });
      expect(res.body.errors[0].message).toMatch(/20301.*limit is 2000/);

      // The same shape with small pages is fine.
      const small = await post(WIDE, { n: 10 });
      expect(small.body.errors).toBeUndefined();
      expect(small.body.data.authors.edges).toHaveLength(3);
      expect(small.body.data.authors.edges[0].node.books.edges).toHaveLength(3);
    });

    it('allows the largest pages the site asks for', async () => {
      const res = await post(`{
        books(first: 100) {
          totalCount pageInfo { hasNextPage endCursor }
          edges { cursor node { id title author { id firstName lastName } } }
        }
        authors(first: 100) { edges { node { id firstName lastName } } }
      }`);
      expect(res.body.errors).toBeUndefined();
      expect(res.body.data.books.edges).toHaveLength(7);
    });

    it('keeps light introspection but refuses a deep one', async () => {
      const light = await post('{ __schema { queryType { name } } }');
      expect(light.body).toEqual({
        data: { __schema: { queryType: { name: 'Query' } } },
      });
      const deep = await post(
        '{ __schema { types { fields { type { fields { type { fields { name } } } } } } } }',
      );
      // graphql-js refuses it first (MaxIntrospectionDepthRule); the depth
      // limit would too.
      expect(deep.status).toBe(400);
      expect(deep.body.data).toBeUndefined();
      expect(deep.body.errors[0].message).toMatch(/introspection depth/i);
    });
  });
});
