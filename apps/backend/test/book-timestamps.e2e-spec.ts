import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { asEditor } from './support/accounts';
import { DataSource } from 'typeorm';
import { createTestApp } from './support/create-test-app';
import { resetDatabase } from './support/reset-database';

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('Book timestamps (e2e)', () => {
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

  it('moves updatedAt forward on update and keeps createdAt', async () => {
    const author = await http()
      .post('/author')
      .set(asEditor())
      .send({ firstName: 'Lena', lastName: 'Voss' })
      .expect(201);
    const created = await http()
      .post('/book')
      .set(asEditor())
      .send({
        title: 'A Map of Small Kindnesses',
        authorId: author.body.id,
        pageCount: 204,
        releaseDate: '2021-03-02',
      })
      .expect(201);
    const before = (await http().get(`/book/${created.body.id}`).expect(200))
      .body;

    // TypeORM 0.3.17 writes `updatedAt = CURRENT_TIMESTAMP` (whole seconds)
    // on update, while inserts get microseconds, so wait past the next
    // second for the comparison to be meaningful.
    await pause(1100);
    await http()
      .patch(`/book/${created.body.id}`)
      .set(asEditor())
      .send({ pageCount: 205 })
      .expect(200);
    const after = (await http().get(`/book/${created.body.id}`).expect(200))
      .body;

    expect(after.createdAt).toBe(before.createdAt);
    expect(new Date(after.updatedAt).getTime()).toBeGreaterThan(
      new Date(before.updatedAt).getTime(),
    );
  });

  it('declares book.updatedAt with ON UPDATE like author.updatedAt', async () => {
    const rows: { TABLE_NAME: string; EXTRA: string }[] = await app
      .get(DataSource)
      .query(
        `SELECT TABLE_NAME, EXTRA FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND COLUMN_NAME = 'updatedAt'
           AND TABLE_NAME IN ('author', 'book')
         ORDER BY TABLE_NAME`,
      );
    expect(rows).toEqual([
      { TABLE_NAME: 'author', EXTRA: expect.stringMatching(/on update/i) },
      { TABLE_NAME: 'book', EXTRA: expect.stringMatching(/on update/i) },
    ]);
  });
});
