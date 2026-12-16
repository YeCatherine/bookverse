import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp } from './support/create-test-app';
import { resetDatabase } from './support/reset-database';
import { asEditor } from './support/accounts';

/**
 * Locks in the REST contract the frontend uses for authors and books:
 * record shapes, the pagination envelope, and every CRUD step.
 */
describe('Author and book CRUD (e2e)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  const iso = expect.stringMatching(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
  );

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
  });

  afterAll(async () => {
    await app.close();
  });

  const createAuthor = (firstName: string, lastName: string) =>
    http()
      .post('/author')
      .set(asEditor())
      .send({ firstName, lastName })
      .expect(201)
      .then((res) => res.body);

  describe('authors', () => {
    it('creates, reads, updates and deletes an author', async () => {
      const created = await createAuthor('Elise', 'Rowan');
      expect(created).toEqual({
        id: expect.any(Number),
        firstName: 'Elise',
        lastName: 'Rowan',
        createdAt: iso,
        updatedAt: iso,
      });

      const detail = await http().get(`/author/${created.id}`).expect(200);
      expect(detail.body).toEqual(created);

      const updated = await http()
        .patch(`/author/${created.id}`)
        .set(asEditor())
        .send({ lastName: 'Rowan-Hale' })
        .expect(200);
      expect(updated.body).toMatchObject({
        id: created.id,
        firstName: 'Elise',
        lastName: 'Rowan-Hale',
      });

      await http().delete(`/author/${created.id}`).set(asEditor()).expect(200);
      const list = await http().get('/author').expect(200);
      expect(list.body.count).toBe(0);
    });

    it('pages the author list with the documented envelope', async () => {
      for (let i = 1; i <= 12; i++) {
        await createAuthor(`Author${i}`, 'Fixture');
      }

      const first = await http().get('/author?page=1&limit=5').expect(200);
      expect(first.body).toMatchObject({
        count: 12,
        currentPage: 1,
        totalPages: 3,
      });
      expect(first.body.data.map((a) => a.firstName)).toEqual([
        'Author1',
        'Author2',
        'Author3',
        'Author4',
        'Author5',
      ]);

      const last = await http().get('/author?page=3&limit=5').expect(200);
      expect(last.body.currentPage).toBe(3);
      expect(last.body.data.map((a) => a.firstName)).toEqual([
        'Author11',
        'Author12',
      ]);
    });

    it.each([
      ['no query', ''],
      ['zero values', '?page=0&limit=0'],
      ['non-numeric values', '?page=abc&limit=xyz'],
    ])('falls back to page 1 of 10 for %s', async (_label, query) => {
      for (let i = 1; i <= 11; i++) {
        await createAuthor(`Author${i}`, 'Fixture');
      }
      const res = await http().get(`/author${query}`).expect(200);
      expect(res.body).toMatchObject({
        count: 11,
        currentPage: 1,
        totalPages: 2,
      });
      expect(res.body.data).toHaveLength(10);
    });
  });

  describe('books', () => {
    it('creates, reads, updates and deletes a book', async () => {
      const author = await createAuthor('Lena', 'Voss');
      const created = await http()
        .post('/book')
        .set(asEditor())
        .send({
          title: 'A Map of Small Kindnesses',
          authorId: author.id,
          pageCount: 204,
          releaseDate: '2021-03-02',
        })
        .expect(201);
      expect(created.body).toMatchObject({
        id: expect.any(Number),
        title: 'A Map of Small Kindnesses',
        pageCount: 204,
        createdAt: iso,
        updatedAt: iso,
        releaseDate: '2021-03-02',
      });

      const detail = await http().get(`/book/${created.body.id}`).expect(200);
      expect(detail.body).toEqual({
        id: created.body.id,
        title: 'A Map of Small Kindnesses',
        pageCount: 204,
        createdAt: iso,
        updatedAt: iso,
        releaseDate: '2021-03-02',
        offlineAllowed: false,
        author: {
          id: author.id,
          firstName: 'Lena',
          lastName: 'Voss',
          createdAt: iso,
          updatedAt: iso,
        },
      });

      await http()
        .patch(`/book/${created.body.id}`)
        .set(asEditor())
        .send({ title: 'A Map of Small Kindnesses (paperback)' })
        .expect(200);
      const renamed = await http().get(`/book/${created.body.id}`).expect(200);
      expect(renamed.body.title).toBe('A Map of Small Kindnesses (paperback)');

      await http()
        .delete(`/book/${created.body.id}`)
        .set(asEditor())
        .expect(200);
      const list = await http().get('/book').expect(200);
      expect(list.body).toEqual({
        data: [],
        count: 0,
        currentPage: 1,
        totalPages: 0,
      });
    });

    it('lists books without embedding the author', async () => {
      const author = await createAuthor('Lena', 'Voss');
      await http()
        .post('/book')
        .set(asEditor())
        .send({
          title: 'A Map of Small Kindnesses',
          authorId: author.id,
          pageCount: 204,
          releaseDate: '2021-03-02',
        })
        .expect(201);
      const list = await http().get('/book').expect(200);
      expect(list.body.data).toHaveLength(1);
      expect(Object.keys(list.body.data[0]).sort()).toEqual([
        'createdAt',
        'id',
        'offlineAllowed',
        'pageCount',
        'releaseDate',
        'title',
        'updatedAt',
      ]);
    });

    it('keeps the author when one of their books is deleted', async () => {
      const author = await createAuthor('Lena', 'Voss');
      const book = await http()
        .post('/book')
        .set(asEditor())
        .send({
          title: 'A Map of Small Kindnesses',
          authorId: author.id,
          pageCount: 204,
          releaseDate: '2021-03-02',
        })
        .expect(201);
      await http().delete(`/book/${book.body.id}`).set(asEditor()).expect(200);
      const res = await http().get(`/author/${author.id}`).expect(200);
      expect(res.body.lastName).toBe('Voss');
    });
  });
});
