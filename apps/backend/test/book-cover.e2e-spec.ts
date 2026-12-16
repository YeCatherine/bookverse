import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { asEditor } from './support/accounts';
import { createTestApp } from './support/create-test-app';
import { resetDatabase } from './support/reset-database';

describe('Generated book covers (e2e)', () => {
  let app: INestApplication;
  let bookId: number;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    const author = await request(app.getHttpServer())
      .post('/author')
      .set(asEditor())
      .send({ firstName: 'Elise', lastName: 'Rowan' })
      .expect(201);
    const book = await request(app.getHttpServer())
      .post('/book')
      .set(asEditor())
      .send({
        title: 'The Quiet Grove',
        authorId: author.body.id,
        pageCount: 312,
        releaseDate: '2023-04-18',
      })
      .expect(201);
    bookId = book.body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const cover = (id: number | string = bookId) =>
    request(app.getHttpServer()).get(`/book/${id}/cover.svg`);

  it('serves a cacheable, locked-down SVG for the book', async () => {
    const res = await cover().expect(200);
    expect(res.headers['content-type']).toBe('image/svg+xml; charset=utf-8');
    expect(res.headers['etag']).toMatch(/^"[A-Za-z0-9_-]{27}"$/);
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBe(
      "default-src 'none'; style-src 'unsafe-inline'",
    );
    const body = res.body.toString('utf8');
    expect(body).toContain(
      '<title>Cover of The Quiet Grove by Elise Rowan</title>',
    );
  });

  it('answers 304 without a body when the ETag still matches', async () => {
    const first = await cover().expect(200);
    const again = await cover()
      .set('If-None-Match', first.headers['etag'])
      .expect(304);
    expect(again.text ?? '').toBe('');
    expect(again.headers['etag']).toBe(first.headers['etag']);
  });

  it('returns the same bytes every time and new ones after a title change', async () => {
    const a = await cover().expect(200);
    const b = await cover().expect(200);
    expect(b.body.equals(a.body)).toBe(true);
    expect(b.headers['etag']).toBe(a.headers['etag']);

    await request(app.getHttpServer())
      .patch(`/book/${bookId}`)
      .set(asEditor())
      .send({ title: 'The Cedar Letters' })
      .expect(200);
    const changed = await cover()
      .set('If-None-Match', a.headers['etag'])
      .expect(200);
    expect(changed.headers['etag']).not.toBe(a.headers['etag']);
    expect(changed.body.toString('utf8')).toContain('The Cedar Letters');
  });

  it('answers 404 for an unknown book and 400 for a bad id', async () => {
    await cover(999999).expect(404);
    await cover('abc').expect(400);
  });
});
