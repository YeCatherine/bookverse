import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp } from './support/create-test-app';
import { resetDatabase } from './support/reset-database';
import { asEditor } from './support/accounts';

describe('Error responses (e2e)', () => {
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

  describe.each(['author', 'book'])('missing %s', (entity) => {
    it('answers 404 on read', async () => {
      await http().get(`/${entity}/4242`).expect(404);
    });

    it('answers 404 on update', async () => {
      await http()
        .patch(`/${entity}/4242`)
        .set(asEditor())
        .send({})
        .expect(404);
    });

    it('answers 404 on delete', async () => {
      await http().delete(`/${entity}/4242`).set(asEditor()).expect(404);
    });

    it('answers 400 for a non-numeric id', async () => {
      await http().get(`/${entity}/abc`).expect(400);
    });
  });

  it('refuses to delete an author who still has books and keeps both', async () => {
    const author = await http()
      .post('/author')
      .set(asEditor())
      .send({ firstName: 'Marin', lastName: 'Ellery' })
      .expect(201);
    const book = await http()
      .post('/book')
      .set(asEditor())
      .send({
        title: 'The Cedar Letters',
        authorId: author.body.id,
        pageCount: 248,
        releaseDate: '2022-09-06',
      })
      .expect(201);

    const res = await http()
      .delete(`/author/${author.body.id}`)
      .set(asEditor())
      .expect(409);
    expect(res.body.message).toMatch(/book/i);

    await http().get(`/author/${author.body.id}`).expect(200);
    await http().get(`/book/${book.body.id}`).expect(200);
  });
});
