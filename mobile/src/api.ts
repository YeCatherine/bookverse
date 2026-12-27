import { Platform } from 'react-native';
import { RequestError } from './model';
import type {
  Account,
  Annotation,
  Book,
  Chapter,
  ChapterSummary,
  NewAnnotation,
  Place,
  SyncApi,
} from './model';

/** The BookVerse API; the Android emulator reaches the host at 10.0.2.2. */
export const API_URL = (
  process.env.EXPO_PUBLIC_BOOKVERSE_API_URL ??
  (Platform.OS === 'android' ? 'http://10.0.2.2:5302' : 'http://127.0.0.1:5302')
).replace(/\/+$/, '');

const TIMEOUT_MS = 8000;

/**
 * One request. The session is the API's httpOnly cookie, which the native
 * HTTP stack keeps; state-changing requests carry the CSRF header the API
 * asks for. No connection (or no answer in time) is RequestError('offline').
 */
async function request<T>(
  method: string,
  path: string,
  body?: unknown
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method,
      credentials: 'include',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(method === 'GET' ? {} : { 'X-BookVerse-CSRF': '1' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new RequestError(
      'offline',
      'The BookVerse service cannot be reached.'
    );
  } finally {
    clearTimeout(timer);
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const message = (data as { message?: unknown } | null)?.message;
    // The API's errors carry statusCode; a portal's or proxy's page does not.
    const fromApi =
      typeof (data as { statusCode?: unknown } | null)?.statusCode === 'number';
    throw new RequestError(
      res.status,
      Array.isArray(message)
        ? message.join('. ')
        : typeof message === 'string'
          ? message
          : `Request failed (${res.status})`,
      fromApi
    );
  }
  return data as T;
}

export const signIn = (email: string, password: string) =>
  request<Account>('POST', '/auth/login', { email, password });

export const signOut = () => request<void>('POST', '/auth/logout');

export const me = () => request<Account>('GET', '/auth/me');

/**
 * The whole catalogue, page by page (the API gives at most 100 books each).
 * All or nothing: a title missing here counts as withdrawn (withBooks).
 */
export async function listBooks(): Promise<Book[]> {
  const books: Book[] = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const answer = await request<{ data: Book[]; totalPages?: number }>(
      'GET',
      `/book?page=${page}&limit=100`
    );
    books.push(...answer.data);
    pages = answer.totalPages ?? 1;
  }
  return books.map(({ id, title, releaseDate, offlineAllowed }) => ({
    id,
    title,
    releaseDate,
    // Dropping this made every title online-only on the phone.
    offlineAllowed: offlineAllowed === true,
  }));
}

export const listChapters = (bookId: number) =>
  request<ChapterSummary[]>('GET', `/book/${bookId}/chapters`);

export async function readChapter(
  bookId: number,
  position: number
): Promise<Chapter> {
  const c = await request<Chapter>(
    'GET',
    `/book/${bookId}/chapters/${position}`
  );
  return { id: c.id, position: c.position, title: c.title, body: c.body };
}

export async function getProgress(bookId: number): Promise<Place | null> {
  const { progress } = await request<{ progress: Place | null }>(
    'GET',
    `/reading/books/${bookId}/progress`
  );
  return progress
    ? {
        chapter: progress.chapter,
        paragraph: progress.paragraph,
        offset: progress.offset,
      }
    : null;
}

export const getAnnotations = (bookId: number) =>
  request<Annotation[]>('GET', `/reading/books/${bookId}/annotations`);

export const syncApi: SyncApi = {
  saveProgress: (bookId, place) =>
    request('PUT', `/reading/books/${bookId}/progress`, place),
  createAnnotation: (bookId, a: NewAnnotation) =>
    request('POST', `/reading/books/${bookId}/annotations`, a),
};
