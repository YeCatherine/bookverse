import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { asEditor } from './support/accounts';
import { createTestApp } from './support/create-test-app';
import { resetDatabase } from './support/reset-database';

describe('Book ↔ author link (e2e)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
  });

  afterAll(async () => {
    await app.close();
  });

  const author = (firstName: string, lastName: string) =>
    http()
      .post('/author')
      .set(asEditor())
      .send({ firstName, lastName })
      .expect(201)
      .then((res) => res.body as { id: number });

  const book = (authorId: number) =>
    http()
      .post('/book')
      .set(asEditor())
      .send({
        title: 'The Cedar Letters',
        authorId,
        pageCount: 248,
        releaseDate: '2022-09-06',
      })
      .expect(201)
      .then((res) => res.body as { id: number });

  it('stores the author given by authorId and returns it on the detail', async () => {
    const marin = await author('Marin', 'Ellery');
    const created = await book(marin.id);

    const res = await http().get(`/book/${created.id}`).expect(200);
    expect(res.body.author).toMatchObject({
      id: marin.id,
      firstName: 'Marin',
      lastName: 'Ellery',
    });
  });

  it('moves a book to another author on update', async () => {
    const marin = await author('Marin', 'Ellery');
    const lena = await author('Lena', 'Voss');
    const created = await book(marin.id);

    await http()
      .patch(`/book/${created.id}`)
      .set(asEditor())
      .send({ authorId: lena.id })
      .expect(200);

    const res = await http().get(`/book/${created.id}`).expect(200);
    expect(res.body.author).toMatchObject({ id: lena.id, lastName: 'Voss' });
  });

  it('keeps the author when an update does not mention it', async () => {
    const marin = await author('Marin', 'Ellery');
    const created = await book(marin.id);

    await http()
      .patch(`/book/${created.id}`)
      .set(asEditor())
      .send({ pageCount: 250 })
      .expect(200);

    const res = await http().get(`/book/${created.id}`).expect(200);
    expect(res.body).toMatchObject({
      pageCount: 250,
      author: { id: marin.id },
    });
  });

  it('rejects an authorId that does not exist', async () => {
    const res = await http()
      .post('/book')
      .set(asEditor())
      .send({
        title: 'Orphan',
        authorId: 4242,
        pageCount: 10,
        releaseDate: '2022-09-06',
      })
      .expect(400);
    expect(res.body.message).toMatch(/author/i);
  });
});
