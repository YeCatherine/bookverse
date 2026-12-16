import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { createTestApp } from './support/create-test-app';
import { resetDatabase } from './support/reset-database';
import { asEditor } from './support/accounts';
import { CSRF, signUp, TestReader } from './support/accounts';

const CHAPTER_ONE = [
  'The bus left Nell at the end of the road.',
  'She had come anyway, with a ledger under one arm.',
  'Nobody met her.',
].join('\n\n');
const CHAPTER_TWO = 'Each page was a year.\n\nEach line was a tree.';

const uuid = (n: number) =>
  `7b0c4a8e-2f51-4c51-9a55-${String(n).padStart(12, '0')}`;

describe('Reading progress and annotations (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let alice: TestReader;
  let bruno: TestReader;
  let book: number;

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
      .set(asEditor())
      .send({ firstName: 'Elise', lastName: 'Rowan' })
      .expect(201);
    book = (
      await http()
        .post('/book')
        .set(asEditor())
        .send({
          title: 'The Quiet Grove',
          authorId: author.body.id,
          pageCount: 312,
          releaseDate: '2023-04-18',
        })
        .expect(201)
    ).body.id;
    for (const [position, title, body] of [
      [1, 'Arrival', CHAPTER_ONE],
      [2, 'The Pear Ledger', CHAPTER_TWO],
    ] as const) {
      await db.query(
        'INSERT INTO chapter (position, title, body, bookId) VALUES (?, ?, ?, ?)',
        [position, title, body, book],
      );
    }
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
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
  const progressUrl = () => `/reading/books/${book}/progress`;
  const annotationsUrl = () => `/reading/books/${book}/annotations`;
  const place = (chapter: number, paragraph: number, offset: number) => ({
    chapter,
    paragraph,
    offset,
  });

  it('keeps the furthest place unless the reader chooses to go back', async () => {
    await as(alice).get(progressUrl()).expect(200, { progress: null });

    const first = await as(alice)
      .put(progressUrl())
      .send(place(1, 1, 250))
      .expect(200);
    expect(first.body).toMatchObject({
      moved: true,
      progress: place(1, 1, 250),
    });
    await as(alice)
      .put(progressUrl())
      .send(place(2, 0, 0))
      .expect(200);

    // An old tab still on chapter 1 reports in: the place stays.
    const stale = await as(alice)
      .put(progressUrl())
      .send(place(1, 2, 900))
      .expect(200);
    expect(stale.body).toMatchObject({
      moved: false,
      progress: place(2, 0, 0),
    });

    // Re-reading on purpose moves it back.
    const back = await as(alice)
      .put(progressUrl())
      .send({ ...place(1, 0, 0), backward: true })
      .expect(200);
    expect(back.body).toMatchObject({ moved: true, progress: place(1, 0, 0) });
    expect((await as(alice).get(progressUrl()).expect(200)).body).toMatchObject(
      {
        progress: place(1, 0, 0),
      },
    );
    // Bruno's place in the same book is his own.
    await as(bruno).get(progressUrl()).expect(200, { progress: null });
  });

  it('answers every racing save, first or not, without a deadlock', async () => {
    // Device bursts: twelve saves at once, ten times over, half of them
    // racing the first save of the book.
    for (let round = 0; round < 10; round++) {
      if (round % 2 === 0) await db.query('DELETE FROM reading_progress');
      const places = Array.from({ length: 12 }, (_, i) =>
        place(1 + (i % 2), Math.floor(i / 2) % 2, (round * 37 + i * 83) % 1001),
      );
      const results = await Promise.all(
        places.map((p) => as(alice).put(progressUrl()).send(p)),
      );
      expect(results.map((r) => r.status)).toEqual(places.map(() => 200));
      const furthest = [...places].sort(
        (a, b) =>
          b.chapter - a.chapter ||
          b.paragraph - a.paragraph ||
          b.offset - a.offset,
      )[0];
      if (round % 2 === 0) {
        expect(
          (await as(alice).get(progressUrl()).expect(200)).body.progress,
        ).toMatchObject(furthest);
      }
    }
  });

  it('settles racing progress saves on the furthest place', async () => {
    const places = [
      place(1, 0, 100),
      place(2, 1, 500),
      place(1, 2, 0),
      place(2, 0, 999),
      place(1, 1, 1000),
    ];
    const results = await Promise.all(
      places.map((p) => as(alice).put(progressUrl()).send(p)),
    );
    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    const [{ n }] = await db.query(
      'SELECT COUNT(*) AS n FROM reading_progress',
    );
    expect(Number(n)).toBe(1);
    expect((await as(alice).get(progressUrl())).body.progress).toMatchObject(
      place(2, 1, 500),
    );
  });

  it('checks every place against the book', async () => {
    for (const [body, status] of [
      [place(3, 0, 0), 404],
      [place(1, 3, 0), 400],
      [place(1, 0, 1001), 400],
      [place(0, 0, 0), 400],
      [{ ...place(1, 0, 0), backward: 'yes' }, 400],
    ] as const) {
      await as(alice).put(progressUrl()).send(body).expect(status);
    }
    await as(alice)
      .put('/reading/books/999999/progress')
      .send(place(1, 0, 0))
      .expect(404);
    await http().get(progressUrl()).expect(401);
    await http()
      .put(progressUrl())
      .set('Cookie', alice.cookie)
      .send(place(1, 0, 0))
      .expect(403);
  });

  it('anchors a highlight to exact chapter text and never duplicates it', async () => {
    const highlight = {
      clientId: uuid(1),
      chapter: 1,
      paragraph: 1,
      start: 26,
      end: 34,
      quote: 'a ledger',
      note: '  Remember this.  ',
    };
    const created = await as(alice)
      .post(annotationsUrl())
      .send(highlight)
      .expect(201);
    expect(created.body).toMatchObject({
      ...highlight,
      note: 'Remember this.',
      version: 1,
    });

    // A retry (lost response, offline replay) returns the same one.
    const replay = await as(alice)
      .post(annotationsUrl())
      .send(highlight)
      .expect(200);
    expect(replay.body.id).toBe(created.body.id);
    const racing = await Promise.all(
      [2, 2, 2].map(() =>
        as(alice)
          .post(annotationsUrl())
          .send({ ...highlight, clientId: uuid(2), note: null }),
      ),
    );
    expect(racing.map((r) => r.status).sort()).toEqual([200, 200, 201]);
    expect(new Set(racing.map((r) => r.body.id)).size).toBe(1);
    // The same clientId for another span is refused.
    await as(alice)
      .post(annotationsUrl())
      .send({ ...highlight, start: 0, end: 3, quote: 'She' })
      .expect(409);

    // Quotes must match the text at those offsets.
    for (const bad of [
      { quote: 'a ledgeR' },
      { start: 27 },
      { paragraph: 3 },
      { end: 999 },
      { start: 34, end: 26 },
    ]) {
      await as(alice)
        .post(annotationsUrl())
        .send({ ...highlight, clientId: uuid(3), ...bad })
        .expect(400);
    }
    await as(alice)
      .post(annotationsUrl())
      .send({ ...highlight, clientId: 'not-a-uuid' })
      .expect(400);
    await as(alice)
      .post(annotationsUrl())
      .send({ ...highlight, clientId: uuid(4), note: 'x'.repeat(2001) })
      .expect(400);

    const list = await as(alice).get(annotationsUrl()).expect(200);
    expect(list.body).toHaveLength(2);
    // Bruno sees none of them, and cannot touch them.
    await as(bruno).get(annotationsUrl()).expect(200, []);
    await as(bruno)
      .patch(`/reading/annotations/${created.body.id}`)
      .send({ note: 'mine now', version: 1 })
      .expect(404);
    await as(bruno)
      .delete(`/reading/annotations/${created.body.id}`)
      .expect(404);
    // Bruno may use the same clientId for his own highlight.
    await as(bruno).post(annotationsUrl()).send(highlight).expect(201);
  });

  it('refuses a stale note edit and says what it was changed to', async () => {
    const { body: made } = await as(alice)
      .post(annotationsUrl())
      .send({
        clientId: uuid(5),
        chapter: 2,
        paragraph: 1,
        start: 0,
        end: 9,
        quote: 'Each line',
      })
      .expect(201);
    const url = `/reading/annotations/${made.id}`;

    // Phone and laptop both start from version 1; the phone saves first.
    const phone = await as(alice)
      .patch(url)
      .send({ note: 'From the phone', version: 1 })
      .expect(200);
    expect(phone.body).toMatchObject({ note: 'From the phone', version: 2 });
    const laptop = await as(alice)
      .patch(url)
      .send({ note: 'From the laptop', version: 1 })
      .expect(409);
    expect(laptop.body).toMatchObject({
      statusCode: 409,
      message: 'This note was changed somewhere else',
      current: { id: made.id, note: 'From the phone', version: 2 },
    });
    // Knowing the current version, the laptop may overwrite on purpose.
    await as(alice)
      .patch(url)
      .send({ note: 'From the laptop', version: 2 })
      .expect(200);

    // Exactly one of two racing edits from the same version wins.
    const racing = await Promise.all(
      ['A', 'B'].map((note) => as(alice).patch(url).send({ note, version: 3 })),
    );
    expect(racing.map((r) => r.status).sort()).toEqual([200, 409]);
    const final = (await as(alice).get(annotationsUrl())).body[0];
    expect(final.version).toBe(4);
    expect(final.note).toBe(racing.find((r) => r.status === 200)!.body.note);

    // Clearing the note keeps the highlight; deleting it removes it.
    await as(alice).patch(url).send({ note: null, version: 4 }).expect(200);
    await as(alice).delete(url).expect(204);
    await as(alice).delete(url).expect(404);
    await as(alice).patch(url).send({ note: 'x', version: 5 }).expect(404);
  });

  it('removes progress and notes with the book or the account', async () => {
    await as(alice)
      .put(progressUrl())
      .send(place(1, 0, 0))
      .expect(200);
    await as(alice)
      .post(annotationsUrl())
      .send({
        clientId: uuid(6),
        chapter: 1,
        paragraph: 2,
        start: 0,
        end: 6,
        quote: 'Nobody',
      })
      .expect(201);
    await db.query('DELETE FROM account WHERE id = ?', [alice.id]);
    const count = async (table: string) =>
      Number((await db.query(`SELECT COUNT(*) AS n FROM ${table}`))[0].n);
    expect(await count('reading_progress')).toBe(0);
    expect(await count('annotation')).toBe(0);

    await as(bruno)
      .put(progressUrl())
      .send(place(1, 0, 0))
      .expect(200);
    await http().delete(`/book/${book}`).set(asEditor()).expect(200);
    expect(await count('reading_progress')).toBe(0);
  });
});
