import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { asEditor } from './support/accounts';
import { DataSource } from 'typeorm';
import { createTestApp } from './support/create-test-app';
import { resetDatabase } from './support/reset-database';

/**
 * Date policy: a release date is a calendar day ("YYYY-MM-DD") that
 * reads back unchanged whatever time zone the API process or MySQL runs
 * in; createdAt/updatedAt are instants serialised in UTC. Run this suite
 * under several TZ values (npm run test:e2e:timezones).
 */
describe(`Release dates and timestamps, TZ=${
  process.env.TZ ?? 'unset'
} (e2e)`, () => {
  let app: INestApplication;
  let authorId: number;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    const res = await request(app.getHttpServer())
      .post('/author')
      .set(asEditor())
      .send({ firstName: 'Elise', lastName: 'Rowan' })
      .expect(201);
    authorId = res.body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const createBook = (releaseDate: unknown) =>
    request(app.getHttpServer()).post('/book').set(asEditor()).send({
      title: 'The Quiet Grove',
      authorId,
      pageCount: 312,
      releaseDate,
    });

  it.each(['2023-04-18', '2024-01-01', '2023-12-31', '2024-02-29'])(
    'keeps the calendar day %s on create, read, list and update',
    async (day) => {
      const created = await createBook(day).expect(201);
      expect(created.body.releaseDate).toBe(day);
      const id = created.body.id;

      const read = await request(app.getHttpServer()).get(`/book/${id}`);
      expect(read.body.releaseDate).toBe(day);

      const list = await request(app.getHttpServer()).get('/book');
      expect(list.body.data[0].releaseDate).toBe(day);

      const [{ storedDay }] = await app
        .get(DataSource)
        .query(
          "SELECT DATE_FORMAT(releaseDate, '%Y-%m-%d') AS storedDay FROM book WHERE id = ?",
          [id],
        );
      expect(storedDay).toBe(day);

      await request(app.getHttpServer())
        .patch(`/book/${id}`)
        .set(asEditor())
        .send({ releaseDate: '2021-03-02' })
        .expect(200);
      const updated = await request(app.getHttpServer()).get(`/book/${id}`);
      expect(updated.body.releaseDate).toBe('2021-03-02');
    },
  );

  it.each([
    ['an impossible day', '2023-02-30'],
    ['a date-time', '2023-04-18T10:00:00Z'],
    ['a non-padded date', '2023-4-8'],
    ['a number', 20230418],
  ])('rejects %s as release date', async (_label, value) => {
    const res = await createBook(value).expect(400);
    expect(JSON.stringify(res.body.message)).toContain('releaseDate');
  });

  it('serialises createdAt and updatedAt as the current UTC instant', async () => {
    const before = Date.now();
    const created = await createBook('2023-04-18').expect(201);
    const read = await request(app.getHttpServer()).get(
      `/book/${created.body.id}`,
    );

    for (const field of ['createdAt', 'updatedAt']) {
      expect(read.body[field]).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
      );
      // A time-zone mix-up shifts the value by whole hours.
      expect(Math.abs(Date.parse(read.body[field]) - before)).toBeLessThan(
        60_000,
      );
    }
  });
});
