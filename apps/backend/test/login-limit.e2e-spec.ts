import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { MAX_SIGN_INS_PER_IP } from '../src/auth/login-ip-limit';
import { createTestApp } from './support/create-test-app';
import { resetDatabase } from './support/reset-database';
import { CSRF, signUp } from './support/accounts';

/**
 * The limit per address. It has an app of its own because every request of
 * a test run comes from the same loopback address, so its count would
 * otherwise be shared with the other sign-in tests.
 */
describe('Sign-in limit per address (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
    await resetDatabase(app, { editor: false });
  });

  afterAll(async () => {
    await app.close();
  });

  it('refuses one address that floods sign-in with new emails', async () => {
    const reader = await signUp(app, 'Reader Flooded');
    const attempt = (email: string) =>
      request(app.getHttpServer())
        .post('/auth/login')
        .set(CSRF)
        .send({ email, password: 'a long synthetic passphrase' });

    const total = MAX_SIGN_INS_PER_IP + 10;
    const statuses = (
      await Promise.all(
        Array.from({ length: total }, (_, i) =>
          attempt(`flood${i}@example.test`),
        ),
      )
    ).map((r) => r.status);
    expect(statuses.filter((s) => s === 401)).toHaveLength(MAX_SIGN_INS_PER_IP);
    expect(statuses.filter((s) => s === 429)).toHaveLength(10);

    // Over its limit, this address is refused for any email, even a valid one.
    const refused = await attempt(reader.email).expect(429);
    expect(refused.body.message).toMatch(/^Too many sign-in attempts\./);
  });
});
