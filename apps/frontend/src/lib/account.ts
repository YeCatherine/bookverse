import axios from 'axios';
import { API_BASE_URL } from '@/lib/api';

/** A signed-in reader, as GET /auth/me returns it. */
export type Account = {
  id: number;
  email: string;
  displayName: string;
  role: 'reader' | 'editor';
};

/** The fixed shelves every reader has; null marks a reader's own list. */
export type ShelfKind = 'want-to-read' | 'reading' | 'finished';

export type ReadingListSummary = {
  id: number;
  name: string;
  kind: ShelfKind | null;
  bookCount: number;
  createdAt: string;
  updatedAt: string;
};

export type ReadingListItem = {
  position: number;
  addedAt: string;
  book: {
    id: number;
    title: string;
    author: { id: number; firstName: string; lastName: string } | null;
  };
};

export type ReadingList = {
  id: number;
  name: string;
  kind: ShelfKind | null;
  createdAt: string;
  updatedAt: string;
  items: ReadingListItem[];
};

const SAFE_METHODS = new Set(['get', 'head', 'options']);

/**
 * Client for the signed-in routes (/auth, /library). It sends the httpOnly
 * session cookie, which page scripts can never read, and the CSRF header
 * the API requires on every change.
 */
export const accountApi = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

accountApi.interceptors.request.use((config) => {
  if (!SAFE_METHODS.has((config.method ?? 'get').toLowerCase())) {
    config.headers.set('X-BookVerse-CSRF', '1');
  }
  return config;
});

/**
 * Where to go after signing in: `next` when it is a path on this site,
 * else the library. Anything else (another origin, `//host`, `/\host`, or a
 * tab or newline between the slashes, which browsers ignore) would turn the
 * sign-in page into an open redirect. So `next` is read by the URL parser
 * that will follow it, and only a path that stays on the site is returned.
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next?.startsWith('/')) return '/library';
  const site = 'http://site.invalid';
  try {
    const url = new URL(next, site);
    const path = url.pathname + url.search + url.hash;
    // "/.//host" resolves to the path "//host", which is a host again.
    if (url.origin === site && !path.startsWith('//')) return path;
  } catch {
    // Not a URL at all.
  }
  return '/library';
}
