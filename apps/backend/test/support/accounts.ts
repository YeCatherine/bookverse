import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import {
  hashSessionToken,
  newSessionToken,
} from '../../src/auth/session-token';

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

let editorHeaders: Record<string, string> | undefined;

/**
 * Inserts a synthetic editor and a live session for it straight into the
 * database (no password hashing, so it is cheap enough for every reset).
 */
export async function createEditorSession(
  dataSource: DataSource,
): Promise<void> {
  const token = newSessionToken();
  const account = await dataSource.query(
    "INSERT INTO account (email, displayName, passwordHash, role) VALUES ('editor@example.test', 'Test Editor', 'not-a-hash', 'editor')",
  );
  await dataSource.query(
    'INSERT INTO session (tokenHash, accountId, expiresAt) VALUES (?, ?, DATE_ADD(NOW(6), INTERVAL 1 DAY))',
    [hashSessionToken(token), account.insertId],
  );
  editorHeaders = { Cookie: `${SESSION_COOKIE}=${token}`, ...CSRF };
}

/** Cookie and CSRF headers of the editor signed in by the last reset. */
export function asEditor(): Record<string, string> {
  if (!editorHeaders)
    throw new Error('resetDatabase has not signed in an editor yet');
  return editorHeaders;
}
