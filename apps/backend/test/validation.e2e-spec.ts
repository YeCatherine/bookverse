import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { asEditor } from './support/accounts';
import { createTestApp } from './support/create-test-app';
import { resetDatabase } from './support/reset-database';

describe('Request validation (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
  });

  afterAll(async () => {
    await app.close();
  });

  const createAuthor = () =>
    request(app.getHttpServer())
      .post('/author')
      .set(asEditor())
      .send({ firstName: 'Elise', lastName: 'Rowan' })
      .expect(201)
      .then((res) => res.body.id as number);

  it('rejects an author without names', async () => {
    const res = await request(app.getHttpServer())
      .post('/author')
      .set(asEditor())
      .send({})
      .expect(400);
    expect(res.body.message).toEqual(
      expect.arrayContaining([
        expect.stringContaining('firstName'),
        expect.stringContaining('lastName'),
      ]),
    );
  });

  it('rejects empty author names', async () => {
    await request(app.getHttpServer())
      .post('/author')
      .set(asEditor())
      .send({ firstName: '', lastName: 'Rowan' })
      .expect(400);
  });

  it('ignores a client-supplied id and other unknown fields', async () => {
    const res = await request(app.getHttpServer())
      .post('/author')
      .set(asEditor())
      .send({ id: 999, firstName: 'Elise', lastName: 'Rowan', admin: true })
      .expect(201);
    expect(res.body.id).not.toBe(999);
    expect(res.body).not.toHaveProperty('admin');
  });

  it('accepts a book with an ISO release date and numeric strings', async () => {
    const authorId = await createAuthor();
    const res = await request(app.getHttpServer())
      .post('/book')
      .set(asEditor())
      .send({
        title: 'The Quiet Grove',
        authorId: String(authorId),
        pageCount: '312',
        releaseDate: '2023-04-18',
      })
      .expect(201);
    expect(res.body).toMatchObject({
      title: 'The Quiet Grove',
      pageCount: 312,
    });

    // The author must actually be stored, not just accepted and dropped.
    const stored = await request(app.getHttpServer())
      .get(`/book/${res.body.id}`)
      .expect(200);
    expect(stored.body).toMatchObject({
      title: 'The Quiet Grove',
      pageCount: 312,
      author: { id: authorId, firstName: 'Elise', lastName: 'Rowan' },
    });
  });

  it.each([
    ['a missing title', { title: '' }],
    ['a non-numeric page count', { pageCount: 'many' }],
    ['a fractional page count', { pageCount: 12.5 }],
    ['an invalid release date', { releaseDate: 'not-a-date' }],
  ])('rejects a book with %s', async (_label, override) => {
    const authorId = await createAuthor();
    await request(app.getHttpServer())
      .post('/book')
      .set(asEditor())
      .send({
        title: 'The Quiet Grove',
        authorId,
        pageCount: 312,
        releaseDate: '2023-04-18',
        ...override,
      })
      .expect(400);
  });

  it('allows a partial book update', async () => {
    const authorId = await createAuthor();
    const created = await request(app.getHttpServer())
      .post('/book')
      .set(asEditor())
      .send({
        title: 'The Quiet Grove',
        authorId,
        pageCount: 312,
        releaseDate: '2023-04-18',
      })
      .expect(201);
    const res = await request(app.getHttpServer())
      .patch(`/book/${created.body.id}`)
      .set(asEditor())
      .send({ title: 'The Quiet Grove (2nd ed.)' })
      .expect(200);
    expect(res.body).toMatchObject({
      id: created.body.id,
      title: 'The Quiet Grove (2nd ed.)',
      pageCount: 312,
    });
  });
});
