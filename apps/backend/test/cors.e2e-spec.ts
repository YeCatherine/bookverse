import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp } from './support/create-test-app';

describe('CORS (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp({ CORS_ORIGIN: 'http://localhost:5301' });
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows the configured frontend origin', async () => {
    const res = await request(app.getHttpServer())
      .get('/author')
      .set('Origin', 'http://localhost:5301')
      .expect(200);
    expect(res.headers['access-control-allow-origin']).toBe(
      'http://localhost:5301',
    );
  });

  it('does not allow an origin outside the list', async () => {
    const res = await request(app.getHttpServer())
      .get('/author')
      .set('Origin', 'http://localhost:3030')
      .expect(200);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('answers preflight requests for the configured origin', async () => {
    const res = await request(app.getHttpServer())
      .options('/book/1')
      .set('Origin', 'http://localhost:5301')
      .set('Access-Control-Request-Method', 'PATCH')
      .expect(204);
    expect(res.headers['access-control-allow-methods']).toContain('PATCH');
  });

  it('lets the configured origin send the session cookie and CSRF header', async () => {
    const res = await request(app.getHttpServer())
      .options('/library/lists')
      .set('Origin', 'http://localhost:5301')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,x-bookverse-csrf')
      .expect(204);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
    expect(res.headers['access-control-allow-headers']).toBe(
      'content-type,x-bookverse-csrf',
    );
    const other = await request(app.getHttpServer())
      .options('/library/lists')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,x-bookverse-csrf');
    // Without Access-Control-Allow-Origin the browser blocks the call; the
    // cors package still sends Allow-Credentials, which grants nothing alone.
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });
});
