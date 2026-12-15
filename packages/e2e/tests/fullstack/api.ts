import { APIRequestContext, expect } from '@playwright/test';
import { API_BASE_URL } from '../../env';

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
      const del = await request.delete(`${API_BASE_URL}/${entity}/${row.id}`);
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
  const res = await request.post(`${API_BASE_URL}/book`, { data: book });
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
