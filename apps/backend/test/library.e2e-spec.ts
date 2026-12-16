import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { createTestApp } from './support/create-test-app';
import { resetDatabase } from './support/reset-database';
import { CSRF, signUp, TestReader } from './support/accounts';

describe('Reading lists (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let alice: TestReader;
  let bruno: TestReader;
  let grove: number;
  let ledger: number;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(DataSource);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    alice = await signUp(app, 'Reader Alice');
    bruno = await signUp(app, 'Reader Bruno');
    const author = await http()
      .post('/author')
      .send({ firstName: 'Elise', lastName: 'Rowan' })
      .expect(201);
    const book = async (title: string) =>
      (
        await http()
          .post('/book')
          .send({
            title,
            authorId: author.body.id,
            pageCount: 312,
            releaseDate: '2023-04-18',
          })
          .expect(201)
      ).body.id as number;
    grove = await book('The Quiet Grove');
    ledger = await book('The Pear Ledger');
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  /** A request signed in as `reader`, with the CSRF header. */
  const as = (reader: TestReader) => ({
    get: (url: string) => http().get(url).set('Cookie', reader.cookie),
    post: (url: string) =>
      http().post(url).set('Cookie', reader.cookie).set(CSRF),
    patch: (url: string) =>
      http().patch(url).set('Cookie', reader.cookie).set(CSRF),
    put: (url: string) =>
      http().put(url).set('Cookie', reader.cookie).set(CSRF),
    delete: (url: string) =>
      http().delete(url).set('Cookie', reader.cookie).set(CSRF),
  });

  async function aliceList(name = 'Autumn reading'): Promise<number> {
    const res = await as(alice)
      .post('/library/lists')
      .send({ name })
      .expect(201);
    return res.body.id;
  }

  const listRows = () =>
    db.query(
      'SELECT l.id, l.name, l.ownerId, i.bookId, i.position FROM reading_list l LEFT JOIN reading_list_item i ON i.listId = l.id ORDER BY l.id, i.position',
    );

  it('creates, fills, renames and deletes a reading list', async () => {
    const created = await as(alice)
      .post('/library/lists')
      .send({ name: '  Autumn reading  ' })
      .expect(201);
    expect(created.body).toEqual({
      id: expect.any(Number),
      name: 'Autumn reading',
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
      items: [],
    });
    expect(created.headers['cache-control']).toBe('no-store');
    const id = created.body.id;

    await as(alice).put(`/library/lists/${id}/books/${ledger}`).expect(200);
    const added = await as(alice)
      .put(`/library/lists/${id}/books/${grove}`)
      .expect(200);
    expect(
      added.body.items.map(
        (i: { position: number; book: { title: string } }) => [
          i.position,
          i.book.title,
        ],
      ),
    ).toEqual([
      [1, 'The Pear Ledger'],
      [2, 'The Quiet Grove'],
    ]);
    expect(added.body.items[0].book.author).toEqual({
      id: expect.any(Number),
      firstName: 'Elise',
      lastName: 'Rowan',
    });

    // Adding a book that is already there changes nothing.
    const again = await as(alice)
      .put(`/library/lists/${id}/books/${ledger}`)
      .expect(200);
    expect(again.body.items).toEqual(added.body.items);

    const renamed = await as(alice)
      .patch(`/library/lists/${id}`)
      .send({ name: 'Winter reading' })
      .expect(200);
    expect(renamed.body.name).toBe('Winter reading');

    const removed = await as(alice)
      .delete(`/library/lists/${id}/books/${ledger}`)
      .expect(200);
    expect(
      removed.body.items.map((i: { book: { id: number } }) => i.book.id),
    ).toEqual([grove]);
    await as(alice).delete(`/library/lists/${id}/books/${ledger}`).expect(404);

    const summaries = await as(alice).get('/library/lists').expect(200);
    expect(summaries.body).toEqual([
      {
        id,
        name: 'Winter reading',
        bookCount: 1,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      },
    ]);

    await as(alice).delete(`/library/lists/${id}`).expect(204);
    await as(alice).get(`/library/lists/${id}`).expect(404);
    expect(await listRows()).toEqual([]);
  });

  it('answers 401 to every library route without a session', async () => {
    const id = await aliceList();
    const anonymous = [
      http().get('/library/lists'),
      http().get(`/library/lists/${id}`),
      http().post('/library/lists').set(CSRF).send({ name: 'x' }),
      http().patch(`/library/lists/${id}`).set(CSRF).send({ name: 'x' }),
      http().delete(`/library/lists/${id}`).set(CSRF),
      http().put(`/library/lists/${id}/books/${grove}`).set(CSRF),
      http().delete(`/library/lists/${id}/books/${grove}`).set(CSRF),
    ];
    for (const call of anonymous) {
      const res = await call.expect(401);
      expect(res.body.message).toBe('Sign in to continue');
    }
  });

  it('never lets one reader see or change another reader’s list', async () => {
    const id = await aliceList();
    await as(alice).put(`/library/lists/${id}/books/${grove}`).expect(200);
    const before = await listRows();

    // Every route answers as if the list did not exist.
    const notFound = {
      statusCode: 404,
      error: 'Not Found',
      message: `Reading list #${id} not found`,
    };
    await as(bruno).get(`/library/lists/${id}`).expect(404, notFound);
    await as(bruno)
      .patch(`/library/lists/${id}`)
      .send({ name: 'Taken over' })
      .expect(404, notFound);
    await as(bruno)
      .put(`/library/lists/${id}/books/${ledger}`)
      .expect(404, notFound);
    await as(bruno)
      .delete(`/library/lists/${id}/books/${grove}`)
      .expect(404, notFound);
    await as(bruno).delete(`/library/lists/${id}`).expect(404, notFound);
    // …exactly like an id nobody owns.
    await as(bruno)
      .get('/library/lists/999999')
      .expect(404, {
        ...notFound,
        message: 'Reading list #999999 not found',
      });

    await as(bruno).get('/library/lists').expect(200, []);
    expect(await listRows()).toEqual(before);
    const own = await as(alice).get(`/library/lists/${id}`).expect(200);
    expect(own.body.name).toBe('Autumn reading');
    expect(own.body.items).toHaveLength(1);
  });

  it('keeps each reader’s lists apart when both have some', async () => {
    const alicesId = await aliceList('Shared name');
    const brunos = await as(bruno)
      .post('/library/lists')
      .send({ name: 'Shared name' })
      .expect(201);
    await as(bruno)
      .put(`/library/lists/${brunos.body.id}/books/${ledger}`)
      .expect(200);

    const aliceSees = await as(alice).get('/library/lists').expect(200);
    expect(aliceSees.body.map((l: { id: number }) => l.id)).toEqual([alicesId]);
    expect(aliceSees.body[0].bookCount).toBe(0);
    const [{ ownerId }] = await db.query(
      'SELECT ownerId FROM reading_list WHERE id = ?',
      [brunos.body.id],
    );
    expect(ownerId).toBe(bruno.id);
  });

  it('ignores an owner sent in the body', async () => {
    const res = await as(bruno)
      .post('/library/lists')
      .send({ name: 'Mine', owner: { id: alice.id }, ownerId: alice.id })
      .expect(201);
    const [{ ownerId }] = await db.query(
      'SELECT ownerId FROM reading_list WHERE id = ?',
      [res.body.id],
    );
    expect(ownerId).toBe(bruno.id);
    await as(alice).get(`/library/lists/${res.body.id}`).expect(404);
  });

  it('stops working for a reader who signed out', async () => {
    const id = await aliceList();
    await as(alice).post('/auth/logout').expect(204);
    await as(alice).get(`/library/lists/${id}`).expect(401);
  });

  it('requires the CSRF header on changes even with a valid session', async () => {
    const id = await aliceList();
    await http()
      .patch(`/library/lists/${id}`)
      .set('Cookie', alice.cookie)
      .send({ name: 'Forged' })
      .expect(403);
    await http()
      .delete(`/library/lists/${id}`)
      .set('Cookie', alice.cookie)
      .expect(403);
    await http()
      .post('/library/lists')
      .set('Cookie', alice.cookie)
      .set(CSRF)
      .set('Origin', 'https://evil.example')
      .send({ name: 'Forged' })
      .expect(403);
    const own = await as(alice).get('/library/lists').expect(200);
    expect(own.body.map((l: { name: string }) => l.name)).toEqual([
      'Autumn reading',
    ]);
  });

  it('validates names and ids, and 404s an unknown book', async () => {
    const id = await aliceList();
    await as(alice).post('/library/lists').send({ name: '   ' }).expect(400);
    await as(alice)
      .post('/library/lists')
      .send({ name: 'x'.repeat(121) })
      .expect(400);
    await as(alice).patch(`/library/lists/${id}`).send({}).expect(400);
    await as(alice).get('/library/lists/abc').expect(400);
    await as(alice).put(`/library/lists/${id}/books/abc`).expect(400);
    const res = await as(alice)
      .put(`/library/lists/${id}/books/999999`)
      .expect(404);
    expect(res.body.message).toBe('Book #999999 not found');
  });

  it('drops a deleted book from every list, and an account’s lists with the account', async () => {
    const id = await aliceList();
    await as(alice).put(`/library/lists/${id}/books/${grove}`).expect(200);
    await as(alice).put(`/library/lists/${id}/books/${ledger}`).expect(200);
    await http().delete(`/book/${grove}`).expect(200);
    const after = await as(alice).get(`/library/lists/${id}`).expect(200);
    expect(
      after.body.items.map((i: { book: { id: number } }) => i.book.id),
    ).toEqual([ledger]);

    await db.query('DELETE FROM account WHERE id = ?', [alice.id]);
    expect(await listRows()).toEqual([]);
  });

  it('adds a book once when two requests race', async () => {
    const id = await aliceList();
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        as(alice).put(`/library/lists/${id}/books/${grove}`),
      ),
    );
    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    const rows = await db.query(
      'SELECT bookId FROM reading_list_item WHERE listId = ?',
      [id],
    );
    expect(rows).toEqual([{ bookId: grove }]);
  });
});
