import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp } from './support/create-test-app';
import { resetDatabase } from './support/reset-database';
import { asEditor, CSRF, signUp } from './support/accounts';

/** Catalog writes are for editors only; reading stays public. */
describe('Editorial access to the catalog (e2e)', () => {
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

  const author = { firstName: 'Ines', lastName: 'Valder' };

  it('refuses anonymous writes with 401 and leaves the catalog unchanged', async () => {
    await http().post('/author').set(CSRF).send(author).expect(401);
    const created = await http()
      .post('/author')
      .set(asEditor())
      .send(author)
      .expect(201);
    await http()
      .patch(`/author/${created.body.id}`)
      .set(CSRF)
      .send({ lastName: 'X' })
      .expect(401);
    await http().delete(`/author/${created.body.id}`).set(CSRF).expect(401);
    await http()
      .post('/book')
      .set(CSRF)
      .send({
        title: 'Anonymous',
        releaseDate: '2020-01-01',
        authorId: created.body.id,
      })
      .expect(401);
    const list = await http().get('/author').expect(200);
    expect(list.body.data.map((a: { lastName: string }) => a.lastName)).toEqual(
      ['Valder'],
    );
  });

  it('refuses a signed-in reader with 403', async () => {
    const reader = await signUp(app, 'Reader Rhea');
    await http()
      .post('/author')
      .set(CSRF)
      .set('Cookie', reader.cookie)
      .send(author)
      .expect(403);
    const created = await http()
      .post('/author')
      .set(asEditor())
      .send(author)
      .expect(201);
    await http()
      .delete(`/book/${created.body.id}`)
      .set(CSRF)
      .set('Cookie', reader.cookie)
      .expect(403);
  });

  it('requires the CSRF header even from an editor', async () => {
    const { Cookie } = asEditor();
    await http().post('/author').set('Cookie', Cookie).send(author).expect(403);
  });

  it('lets an editor create, update and delete; reads stay public', async () => {
    const created = await http()
      .post('/author')
      .set(asEditor())
      .send(author)
      .expect(201);
    await http()
      .patch(`/author/${created.body.id}`)
      .set(asEditor())
      .send({ lastName: 'Valdes' })
      .expect(200);
    await http().get(`/author/${created.body.id}`).expect(200);
    await http()
      .delete(`/author/${created.body.id}`)
      .set(asEditor())
      .expect(200);
  });
});
