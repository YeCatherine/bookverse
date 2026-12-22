/**
 * Books kept on this device for offline reading. Each downloaded book is
 * one JSON entry in Cache Storage, which the service worker leaves alone
 * and the browser keeps across restarts. Only titles whose rights allow it
 * can be downloaded (the API answers 403 for the others).
 *
 * Everything takes its browser APIs as arguments, so it runs in unit tests
 * with fakes.
 */

export const DOWNLOADS_CACHE = 'bookverse-downloads-v1';

/** Free space to leave on the device after a download, in bytes. */
export const RESERVE_BYTES = 5 * 1024 * 1024;

/** What GET /book/:id/download returns. */
export type BookDownload = {
  id: number;
  title: string;
  author: { firstName: string; lastName: string } | null;
  releaseDate: string;
  updatedAt: string;
  chapters: { position: number; title: string; body: string }[];
};

/** A downloaded book as stored on this device. */
export type OfflineBook = BookDownload & {
  downloadedAt: string;
  /** Size of the stored copy. */
  bytes: number;
};

export type OfflineSummary = Pick<
  OfflineBook,
  'id' | 'title' | 'author' | 'downloadedAt' | 'bytes'
> & { chapterCount: number };

export type OfflineDeps = {
  caches: CacheStorage;
  storage?: Pick<StorageManager, 'estimate' | 'persist' | 'persisted'>;
  now?: () => Date;
};

export class OfflineStorageError extends Error {
  // Plain fields (no parameter properties): unit tests load this file with
  // Node's type stripping.
  readonly reason: 'not-enough-space' | 'unavailable';

  constructor(reason: 'not-enough-space' | 'unavailable', message: string) {
    super(message);
    this.name = 'OfflineStorageError';
    this.reason = reason;
  }
}

/** The cache key of a book's copy (a same-origin URL nothing serves). */
export const entryUrl = (bookId: number) => `/__downloads/book/${bookId}.json`;

const idFromUrl = (url: string) => {
  const match = /\/__downloads\/book\/(\d+)\.json$/.exec(url);
  return match ? Number(match[1]) : null;
};

/** "1.4 MB", "820 KB", "512 B". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Whether `bytes` more fit with RESERVE_BYTES to spare. Without an
 * estimate (older browsers) the write is attempted and a quota error is
 * still caught.
 */
export function roomFor(
  bytes: number,
  estimate: { quota?: number; usage?: number } | undefined,
): { ok: boolean; free: number | null } {
  if (!estimate || estimate.quota === undefined)
    return { ok: true, free: null };
  const free = Math.max(0, estimate.quota - (estimate.usage ?? 0));
  return { ok: free >= bytes + RESERVE_BYTES, free };
}

const tooBig = (bytes: number, free: number | null) =>
  new OfflineStorageError(
    'not-enough-space',
    `Not enough space on this device: the book needs ${formatBytes(bytes)}` +
      (free === null ? '' : `, and about ${formatBytes(free)} is free`) +
      '. Remove a download or free up space, then try again.',
  );

const isQuotaError = (error: unknown) =>
  error instanceof Error &&
  (error.name === 'QuotaExceededError' || /quota/i.test(error.message ?? ''));

/**
 * Keeps a copy of `book`. Refuses (OfflineStorageError) when the device
 * lacks room; a failed write leaves nothing half-saved. Asks the browser to
 * keep downloads when space runs low; returns whether it agreed.
 */
export async function saveBook(
  deps: OfflineDeps,
  book: BookDownload,
): Promise<{ book: OfflineBook; persisted: boolean }> {
  const draft: OfflineBook = {
    ...book,
    downloadedAt: (deps.now?.() ?? new Date()).toISOString(),
    bytes: 0,
  };
  // The size is part of the JSON, so measure until it describes itself
  // (two rounds settle unless the digit count changes again).
  for (let round = 0; round < 3; round++) {
    const size = new Blob([JSON.stringify(draft)]).size;
    if (size === draft.bytes) break;
    draft.bytes = size;
  }
  const body = JSON.stringify(draft);

  const room = roomFor(draft.bytes, await deps.storage?.estimate?.());
  if (!room.ok) throw tooBig(draft.bytes, room.free);

  const cache = await deps.caches.open(DOWNLOADS_CACHE);
  try {
    await cache.put(
      entryUrl(book.id),
      new Response(body, {
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  } catch (error) {
    await cache.delete(entryUrl(book.id));
    if (isQuotaError(error)) throw tooBig(draft.bytes, room.free);
    throw new OfflineStorageError(
      'unavailable',
      'This browser could not save the book for offline reading.',
    );
  }

  let persisted = false;
  try {
    persisted =
      (await deps.storage?.persisted?.()) ||
      (await deps.storage?.persist?.()) ||
      false;
  } catch {
    persisted = false;
  }
  return { book: draft, persisted };
}

/** The stored copy of a book, or null when it is not downloaded. */
export async function readBook(
  deps: OfflineDeps,
  bookId: number,
): Promise<OfflineBook | null> {
  const cache = await deps.caches.open(DOWNLOADS_CACHE);
  const res = await cache.match(entryUrl(bookId));
  return res ? ((await res.json()) as OfflineBook) : null;
}

/** Every downloaded book, newest download first. */
export async function listBooks(deps: OfflineDeps): Promise<OfflineSummary[]> {
  const cache = await deps.caches.open(DOWNLOADS_CACHE);
  const books: OfflineSummary[] = [];
  for (const request of await cache.keys()) {
    const id = idFromUrl(request.url);
    if (id === null) continue;
    const book = await readBook(deps, id);
    if (!book) continue;
    books.push({
      id: book.id,
      title: book.title,
      author: book.author,
      downloadedAt: book.downloadedAt,
      bytes: book.bytes,
      chapterCount: book.chapters.length,
    });
  }
  return books.sort((a, b) => b.downloadedAt.localeCompare(a.downloadedAt));
}

/** Deletes a book's copy; true when there was one. */
export async function removeBook(
  deps: OfflineDeps,
  bookId: number,
): Promise<boolean> {
  const cache = await deps.caches.open(DOWNLOADS_CACHE);
  return cache.delete(entryUrl(bookId));
}

/**
 * Deletes every download. Called on sign-out: downloads are kept per
 * browser, not per account, so the next person at this browser must not
 * find them.
 */
export async function clearDownloads(deps: OfflineDeps): Promise<void> {
  await deps.caches.delete(DOWNLOADS_CACHE);
}

/**
 * What the API says about a title's offline rights: allowed, withdrawn
 * (the editor turned it off, or the title is gone), or unknown (no answer:
 * offline, server error). Only withdrawn removes a copy.
 */
export type Rights = 'allowed' | 'withdrawn' | 'unknown';

/**
 * Removes the downloads whose rights were withdrawn since they were saved.
 * Returns the ids removed. A title whose rights cannot be checked right now
 * is kept: being offline must not cost the reader their books.
 */
export async function dropWithdrawn(
  deps: OfflineDeps,
  check: (bookId: number) => Promise<Rights>,
): Promise<number[]> {
  const removed: number[] = [];
  for (const book of await listBooks(deps)) {
    if (
      (await check(book.id).catch(() => 'unknown' as const)) === 'withdrawn'
    ) {
      await removeBook(deps, book.id);
      removed.push(book.id);
    }
  }
  return removed;
}

/** Where this browser remembers which account the downloads belong to. */
export const LAST_ACCOUNT_KEY = 'bookverse-downloads-account';

/**
 * Downloads are kept per browser, and sign-out deletes them. A session can
 * also end without a sign-out (it expires), so the next account to sign in
 * must not find the previous one's books: the id of the last account is
 * kept, and the downloads are deleted when another account takes over.
 * Nothing is deleted the first time an account is seen. If the delete
 * fails the old id stays, so the next attempt tries again.
 */
export async function claimDownloads(
  deps: OfflineDeps | null,
  memory: Pick<Storage, 'getItem' | 'setItem'>,
  accountId: number,
): Promise<void> {
  const last = memory.getItem(LAST_ACCOUNT_KEY);
  if (last !== null && last !== String(accountId) && deps) {
    await clearDownloads(deps);
  }
  memory.setItem(LAST_ACCOUNT_KEY, String(accountId));
}

/** The browser's own APIs, or null where offline storage is unavailable. */
export function browserDeps(): OfflineDeps | null {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  return { caches: window.caches, storage: navigator.storage };
}
