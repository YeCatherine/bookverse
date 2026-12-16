import { APIRequestContext, BrowserContext, expect } from '@playwright/test';
import { API_BASE_URL, FIXTURE_CONTROL_URL } from '../../env';

type SessionCookie = { name: string; value: string };
let editorCookie: Promise<SessionCookie> | undefined;

/** A session cookie for a synthetic editor, from the test-only control port. */
export function editorSession(): Promise<SessionCookie> {
  editorCookie ??= fetch(`${FIXTURE_CONTROL_URL}/editor`, { method: 'POST' })
    .then((res) => {
      if (res.status !== 201) throw new Error(`/editor answered ${res.status}`);
      return res.json() as Promise<{ cookie: SessionCookie }>;
    })
    .then((body) => body.cookie);
  return editorCookie;
}

/** Headers for a catalog write made as the editor. */
export async function asEditor() {
  const { name, value } = await editorSession();
  return { Cookie: `${name}=${value}`, 'X-BookVerse-CSRF': '1' };
}

/** Signs the browser context in as the editor (the cookie is for the API host). */
export async function signInAsEditor(context: BrowserContext) {
  const { name, value } = await editorSession();
  await context.addCookies([
    { name, value, url: API_BASE_URL, httpOnly: true, sameSite: 'Lax' },
  ]);
}

type Page<T> = { data: T[]; totalPages: number };
type Row = { id: number };

async function deleteAll(request: APIRequestContext, entity: string) {
  for (;;) {
    const res = await request.get(`${API_BASE_URL}/${entity}?page=1&limit=100`);
    expect(res.ok()).toBeTruthy();
    const { data } = (await res.json()) as Page<Row>;
    if (data.length === 0) {
      return;
    }
    for (const row of data) {
      const del = await request.delete(`${API_BASE_URL}/${entity}/${row.id}`, {
        headers: await asEditor(),
      });
      expect(del.ok()).toBeTruthy();
    }
  }
}

/** Empties the fixture database through the public API (books first). */
export async function resetData(request: APIRequestContext) {
  await deleteAll(request, 'book');
  await deleteAll(request, 'author');
}

export async function createAuthor(
  request: APIRequestContext,
  firstName: string,
  lastName: string
): Promise<Row> {
  const res = await request.post(`${API_BASE_URL}/author`, {
    data: { firstName, lastName },
    headers: await asEditor(),
  });
  expect(res.status()).toBe(201);
  return res.json();
}

export async function createBook(
  request: APIRequestContext,
  book: {
    title: string;
    authorId: number;
    pageCount: number;
    releaseDate: string;
  }
): Promise<Row> {
  const res = await request.post(`${API_BASE_URL}/book`, {
    data: book,
    headers: await asEditor(),
  });
  expect(res.status()).toBe(201);
  return res.json();
}

export async function getJson<T>(
  request: APIRequestContext,
  path: string
): Promise<{ status: number; body: T }> {
  const res = await request.get(`${API_BASE_URL}${path}`);
  return { status: res.status(), body: res.ok() ? await res.json() : null };
}
