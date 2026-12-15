import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp } from './support/create-test-app';
import { resetDatabase } from './support/reset-database';

describe('AppController (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    app = await createTestApp();
    await resetDatabase(app);
  });

  afterEach(async () => {
    await app.close();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Content-Type', /^text\/html/)
      .expect(
        'Hello World! This is the backend service for the book store. ' +
          'Please use the frontend link http://localhost:3030 to access the ' +
          'book store or swagger link http://localhost:3000/api to access ' +
          'the backend service',
      );
  });

  it('/author (GET) reads from the fixture database', () => {
    return request(app.getHttpServer())
      .get('/author')
      .expect(200)
      .expect({ data: [], count: 0, currentPage: 1, totalPages: 0 });
  });
});
