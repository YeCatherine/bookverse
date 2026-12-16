import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';

/** The header CsrfGuard requires on state-changing calls. */
export const CSRF = { 'X-BookVerse-CSRF': '1' };

export const SESSION_COOKIE = 'bookverse_session';

/** A synthetic reader, signed up through the API. */
export interface TestReader {
  id: number;
  email: string;
  /** Cookie header value carrying the reader's session. */
  cookie: string;
}

/** The `name=value` part of the session Set-Cookie header. */
export function sessionCookieOf(res: request.Response): string {
  const header = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const session = header.find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  if (!session) throw new Error('response set no session cookie');
  return session.split(';')[0];
}

export async function signUp(
  app: INestApplication,
  name: string,
  password = 'a long synthetic passphrase',
): Promise<TestReader> {
  const email = `${name.toLowerCase().replace(/\W+/g, '-')}@example.test`;
  const res = await request(app.getHttpServer())
    .post('/auth/register')
    .set(CSRF)
    .send({ email, displayName: name, password })
    .expect(201);
  return { id: res.body.id, email, cookie: sessionCookieOf(res) };
}
