import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { createHash } from 'crypto';
import { createTestApp } from './support/create-test-app';
import { resetDatabase } from './support/reset-database';
import { CSRF, sessionCookieOf, signUp } from './support/accounts';

describe('Accounts and sessions (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(DataSource);
  });

  beforeEach(async () => {
    // These tests inspect the account table, so no editor is added.
    await resetDatabase(app, { editor: false });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const password = 'a long synthetic passphrase';

  it('signs a new reader up with an httpOnly session cookie', async () => {
    const res = await http()
      .post('/auth/register')
      .set(CSRF)
      .send({
        email: '  Reader.A@Example.TEST ',
        displayName: ' Reader A ',
        password,
      })
      .expect(201);

    expect(res.body).toEqual({
      id: expect.any(Number),
      email: 'reader.a@example.test',
      displayName: 'Reader A',
      role: 'reader',
    });
    expect(res.headers['cache-control']).toBe('no-store');
    const [setCookie] = res.headers['set-cookie'] as unknown as string[];
    expect(setCookie).toMatch(
      /^bookverse_session=[A-Za-z0-9_-]{43}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=1209600$/,
    );

    // Only hashes are stored: Argon2id for the password, SHA-256 for the
    // session token.
    const [account] = await db.query('SELECT passwordHash FROM account');
    expect(account.passwordHash).toMatch(/^\$argon2id\$/);
    expect(account.passwordHash).not.toContain(password);
    const token = sessionCookieOf(res).split('=')[1];
    const [session] = await db.query('SELECT tokenHash FROM session');
    expect(session.tokenHash).toBe(
      createHash('sha256').update(token).digest('hex'),
    );
  });

  it('refuses a second account for the same email in any letter case', async () => {
    await signUp(app, 'Reader A');
    const res = await http()
      .post('/auth/register')
      .set(CSRF)
      .send({ email: 'READER-A@example.test', displayName: 'Again', password })
      .expect(409);
    expect(res.body.message).toBe('An account with this email already exists');
  });

  it('validates the sign-up fields', async () => {
    const register = (body: object) =>
      http().post('/auth/register').set(CSRF).send(body);
    await register({
      email: 'not-an-email',
      displayName: 'A',
      password,
    }).expect(400);
    await register({
      email: 'a@example.test',
      displayName: '  ',
      password,
    }).expect(400);
    await register({
      email: 'a@example.test',
      displayName: 'A',
      password: 'short pass',
    }).expect(400);
    await register({
      email: 'a@example.test',
      displayName: 'A',
      password: 'x'.repeat(129),
    }).expect(400);
    expect(await db.query('SELECT id FROM account')).toEqual([]);
  });

  it('signs in with the right password only, with one message for every failure', async () => {
    await signUp(app, 'Reader A');
    const wrong = await http()
      .post('/auth/login')
      .set(CSRF)
      .send({ email: 'reader-a@example.test', password: 'not the passphrase' })
      .expect(401);
    const unknown = await http()
      .post('/auth/login')
      .set(CSRF)
      .send({ email: 'nobody@example.test', password })
      .expect(401);
    expect(wrong.body.message).toBe('Email or password is incorrect');
    expect(unknown.body.message).toBe(wrong.body.message);
    expect(wrong.headers['set-cookie']).toBeUndefined();

    const ok = await http()
      .post('/auth/login')
      .set(CSRF)
      .send({ email: 'Reader-A@example.test', password })
      .expect(200);
    expect(ok.body.email).toBe('reader-a@example.test');
    await http()
      .get('/auth/me')
      .set('Cookie', sessionCookieOf(ok))
      .expect(200, ok.body);
  });

  it('answers 401 without a live session', async () => {
    const reader = await signUp(app, 'Reader A');
    await http().get('/auth/me').expect(401);
    await http()
      .get('/auth/me')
      .set('Cookie', 'bookverse_session=made-up-token')
      .expect(401);

    await http().get('/auth/me').set('Cookie', reader.cookie).expect(200);
    await db.query('UPDATE session SET expiresAt = NOW(6) - INTERVAL 1 SECOND');
    await http().get('/auth/me').set('Cookie', reader.cookie).expect(401);
  });

  it('tells pages who is signed in without failing for visitors', async () => {
    const anonymous = await http().get('/auth/session').expect(200);
    expect(anonymous.body).toEqual({ account: null });
    expect(anonymous.headers['cache-control']).toContain('no-store');
    await http()
      .get('/auth/session')
      .set('Cookie', 'bookverse_session=made-up-token')
      .expect(200, { account: null });

    const reader = await signUp(app, 'Reader A');
    const me = await http()
      .get('/auth/me')
      .set('Cookie', reader.cookie)
      .expect(200);
    await http()
      .get('/auth/session')
      .set('Cookie', reader.cookie)
      .expect(200, { account: me.body });

    await db.query('UPDATE session SET expiresAt = NOW(6) - INTERVAL 1 SECOND');
    await http()
      .get('/auth/session')
      .set('Cookie', reader.cookie)
      .expect(200, { account: null });
  });

  it('signs out: the cookie is cleared and its token stops working', async () => {
    const reader = await signUp(app, 'Reader A');
    const res = await http()
      .post('/auth/logout')
      .set(CSRF)
      .set('Cookie', reader.cookie)
      .expect(204);
    expect(res.headers['set-cookie']).toEqual([
      'bookverse_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0',
    ]);
    await http().get('/auth/me').set('Cookie', reader.cookie).expect(401);
    expect(await db.query('SELECT id FROM session')).toEqual([]);
  });

  it('refuses state-changing calls without the CSRF header or from a foreign origin', async () => {
    const body = { email: 'a@example.test', displayName: 'A', password };
    const missing = await http().post('/auth/register').send(body).expect(403);
    expect(missing.body.message).toBe(
      'Missing x-bookverse-csrf header on a state-changing request',
    );
    await http()
      .post('/auth/register')
      .set(CSRF)
      .set('Origin', 'https://evil.example')
      .send(body)
      .expect(403);
    expect(await db.query('SELECT id FROM account')).toEqual([]);

    // The configured frontend origin is allowed.
    await http()
      .post('/auth/register')
      .set(CSRF)
      .set('Origin', 'http://localhost:3030')
      .send(body)
      .expect(201);
  });

  it('locks an email out after five wrong passwords, even for the right one', async () => {
    await signUp(app, 'Reader Locked');
    const attempt = (pw: string) =>
      http()
        .post('/auth/login')
        .set(CSRF)
        .send({ email: 'reader-locked@example.test', password: pw });
    for (let i = 0; i < 5; i++) await attempt('wrong passphrase').expect(401);
    const locked = await attempt(password).expect(429);
    expect(locked.body.message).toBe(
      'Too many sign-in attempts. Try again in 15 minutes.',
    );
    // Other accounts are not affected.
    await signUp(app, 'Reader Free');
    await http()
      .post('/auth/login')
      .set(CSRF)
      .send({ email: 'reader-free@example.test', password })
      .expect(200);
  });

  it('gives no fresh guesses to other spellings of a locked email', async () => {
    await signUp(app, 'Reader Spelled');
    const attempt = (email: string, pw: string) =>
      http().post('/auth/login').set(CSRF).send({ email, password: pw });
    for (let i = 0; i < 5; i++)
      await attempt('reader-spelled@example.test', 'wrong').expect(401);
    await attempt('reader-spelled@example.test', password).expect(429);

    // Under an accent-insensitive collation MySQL finds the same account
    // for each of these, while the limit counts them as new emails. Even
    // the right password must not get in this way.
    const statuses: Record<string, number> = {};
    for (const email of [
      're\u00e1der-spelled@example.test',
      'reader-spelled@example.test\u200b',
      'rea\u200bder-spelled@example.test',
      'rea\u0001der-spelled@example.test',
    ])
      statuses[JSON.stringify(email)] = (await attempt(email, password)).status;
    expect(new Set(Object.values(statuses))).toEqual(new Set([401]));
  });

  it('locks an unknown email out exactly like a known one', async () => {
    const attempt = () =>
      http()
        .post('/auth/login')
        .set(CSRF)
        .send({ email: 'nobody-here@example.test', password });
    for (let i = 0; i < 5; i++) await attempt().expect(401);
    const locked = await attempt().expect(429);
    expect(locked.body.message).toBe(
      'Too many sign-in attempts. Try again in 15 minutes.',
    );
  });

  it('allows no more than five guesses when they arrive at the same time', async () => {
    await signUp(app, 'Reader Raced');
    const attempt = () =>
      http().post('/auth/login').set(CSRF).send({
        email: 'reader-raced@example.test',
        password: 'wrong passphrase',
      });
    const statuses = (
      await Promise.all(Array.from({ length: 20 }, attempt))
    ).map((r) => r.status);
    expect(statuses.filter((s) => s === 401)).toHaveLength(5);
    expect(statuses.filter((s) => s === 429)).toHaveLength(15);
    await http()
      .post('/auth/login')
      .set(CSRF)
      .send({ email: 'reader-raced@example.test', password })
      .expect(429);
  });
});
