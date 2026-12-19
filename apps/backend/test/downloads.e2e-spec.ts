import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { asEditor, signUp, TestReader } from './support/accounts';
import { createTestApp } from './support/create-test-app';
import { resetDatabase } from './support/reset-database';

/** Whole-book downloads for offline reading, limited to permitted titles. */
describe('Book downloads (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let authorId: number;
  let reader: TestReader;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(DataSource);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    authorId = (
      await request(app.getHttpServer())
        .post('/author')
        .set(asEditor())
        .send({ firstName: 'Elise', lastName: 'Rowan' })
        .expect(201)
    ).body.id;
    reader = await signUp(app, 'Reader Offline');
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  /** A download as the signed-in reader. */
  const download = (bookId: number | string) =>
    http().get(`/book/${bookId}/download`).set('Cookie', reader.cookie);
  const createBook = async (title: string, offlineAllowed?: boolean) =>
    (
      await http()
        .post('/book')
        .set(asEditor())
        .send({
          title,
          authorId,
          pageCount: 120,
          releaseDate: '2023-04-18',
          ...(offlineAllowed === undefined ? {} : { offlineAllowed }),
        })
        .expect(201)
    ).body as { id: number; offlineAllowed: boolean };
  const addChapters = async (bookId: number) => {
    // Out of order on purpose: the download must be in reading order.
    for (const [position, title] of [
      [2, 'The Pear Ledger'],
      [1, 'Arrival'],
    ] as const) {
      await db.query(
        'INSERT INTO chapter (bookId, position, title, body) VALUES (?, ?, ?, ?)',
        [bookId, position, title, `${title} text.\n\nSecond paragraph.`],
      );
    }
  };

  it('books are online-only unless the editor allows downloads', async () => {
    const book = await createBook('The Quiet Grove');
    expect(book.offlineAllowed).toBe(false);
    const fetched = await http().get(`/book/${book.id}`).expect(200);
    expect(fetched.body.offlineAllowed).toBe(false);
  });

  it('a permitted book downloads whole, chapters in reading order', async () => {
    const book = await createBook('The Quiet Grove', true);
    await addChapters(book.id);
    const res = await download(book.id).expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toMatchObject({
      id: book.id,
      title: 'The Quiet Grove',
      author: { firstName: 'Elise', lastName: 'Rowan' },
      releaseDate: '2023-04-18',
    });
    expect(
      res.body.chapters.map((c: { position: number }) => c.position),
    ).toEqual([1, 2]);
    expect(res.body.chapters[0]).toEqual({
      position: 1,
      title: 'Arrival',
      body: 'Arrival text.\n\nSecond paragraph.',
    });
  });

  it('a book whose rights do not allow it cannot be downloaded', async () => {
    const book = await createBook('Notes from the Lower Field');
    await addChapters(book.id);
    const res = await download(book.id).expect(403);
    expect(res.body.message).toMatch(/only be read online/);
    expect(JSON.stringify(res.body)).not.toContain('Second paragraph');
  });

  it('an editor can allow and withdraw downloads', async () => {
    const book = await createBook('The Cedar Letters');
    await http()
      .patch(`/book/${book.id}`)
      .set(asEditor())
      .send({ offlineAllowed: true })
      .expect(200);
    await download(book.id).expect(200);
    await http()
      .patch(`/book/${book.id}`)
      .set(asEditor())
      .send({ offlineAllowed: false })
      .expect(200);
    await download(book.id).expect(403);
  });

  it('rejects a flag that is not a boolean', async () => {
    await http()
      .post('/book')
      .set(asEditor())
      .send({
        title: 'X',
        authorId,
        pageCount: 1,
        releaseDate: '2023-04-18',
        offlineAllowed: 'yes',
      })
      .expect(400);
  });

  it('404 for a missing book', async () => {
    await download(999999).expect(404);
  });

  it('a download needs a signed-in reader, even for a permitted book', async () => {
    const book = await createBook('The Quiet Grove', true);
    await addChapters(book.id);
    const res = await http().get(`/book/${book.id}/download`).expect(401);
    expect(res.body.message).toBe('Sign in to continue');
  });
});
