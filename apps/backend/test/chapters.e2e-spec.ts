import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { asEditor } from './support/accounts';
import { DataSource } from 'typeorm';
import { createTestApp } from './support/create-test-app';
import { resetDatabase } from './support/reset-database';

describe('Book chapters (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let bookId: number;
  let emptyBookId: number;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(DataSource);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    const author = await request(app.getHttpServer())
      .post('/author')
      .set(asEditor())
      .send({ firstName: 'Elise', lastName: 'Rowan' })
      .expect(201);
    const createBook = async (title: string) =>
      (
        await request(app.getHttpServer())
          .post('/book')
          .set(asEditor())
          .send({
            title,
            authorId: author.body.id,
            pageCount: 312,
            releaseDate: '2023-04-18',
          })
          .expect(201)
      ).body.id as number;
    bookId = await createBook('The Quiet Grove');
    emptyBookId = await createBook('Notes from the Lower Field');
    // Inserted out of order: the API must sort by position.
    for (const [position, title] of [
      [2, 'The Pear Ledger'],
      [1, 'Arrival'],
      [3, 'Frost Before Morning'],
    ] as const) {
      await db.query(
        'INSERT INTO chapter (bookId, position, title, body) VALUES (?, ?, ?, ?)',
        [bookId, position, title, `${title} text.\n\nSecond paragraph.`],
      );
    }
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('lists a book’s chapters in order, without their text', async () => {
    const res = await http().get(`/book/${bookId}/chapters`).expect(200);
    expect(res.body).toEqual([
      { id: expect.any(Number), position: 1, title: 'Arrival' },
      { id: expect.any(Number), position: 2, title: 'The Pear Ledger' },
      { id: expect.any(Number), position: 3, title: 'Frost Before Morning' },
    ]);
  });

  it('lists no chapters for a book that has none', async () => {
    await http().get(`/book/${emptyBookId}/chapters`).expect(200, []);
  });

  it('reads one chapter by position, with its neighbours', async () => {
    const res = await http().get(`/book/${bookId}/chapters/2`).expect(200);
    expect(res.body).toEqual({
      id: expect.any(Number),
      position: 2,
      title: 'The Pear Ledger',
      body: 'The Pear Ledger text.\n\nSecond paragraph.',
      previous: { position: 1, title: 'Arrival' },
      next: { position: 3, title: 'Frost Before Morning' },
    });
    const first = await http().get(`/book/${bookId}/chapters/1`).expect(200);
    expect(first.body.previous).toBeNull();
    const last = await http().get(`/book/${bookId}/chapters/3`).expect(200);
    expect(last.body.next).toBeNull();
  });

  it('answers 404 for an unknown book or chapter and 400 for bad numbers', async () => {
    await http().get('/book/999999/chapters').expect(404);
    await http().get('/book/999999/chapters/1').expect(404);
    await http().get(`/book/${bookId}/chapters/9`).expect(404);
    await http().get(`/book/${emptyBookId}/chapters/1`).expect(404);
    await http().get('/book/abc/chapters').expect(400);
    await http().get(`/book/${bookId}/chapters/first`).expect(400);
  });

  it('refuses two chapters at the same position of one book', async () => {
    await expect(
      db.query(
        'INSERT INTO chapter (bookId, position, title, body) VALUES (?, 1, ?, ?)',
        [bookId, 'Duplicate', 'x'],
      ),
    ).rejects.toMatchObject({ code: 'ER_DUP_ENTRY' });
  });

  it('deletes the chapters together with their book', async () => {
    await http().delete(`/book/${bookId}`).set(asEditor()).expect(200);
    const [{ n }] = await db.query(
      'SELECT COUNT(*) AS n FROM chapter WHERE bookId = ?',
      [bookId],
    );
    expect(Number(n)).toBe(0);
  });
});
