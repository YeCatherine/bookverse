import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DOWNLOADS_CACHE,
  RESERVE_BYTES,
  OfflineStorageError,
  clearDownloads,
  dropWithdrawn,
  entryUrl,
  formatBytes,
  listBooks,
  readBook,
  removeBook,
  roomFor,
  saveBook,
  type BookDownload,
  type OfflineDeps,
} from '../../../../apps/frontend/src/lib/offline.ts';

/** An in-memory Cache Storage, optionally failing writes like a full disk. */
function fakeCaches(options: { failPut?: Error } = {}) {
  const stores = new Map<string, Map<string, string>>();
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name)!;
    const url = (key: RequestInfo | URL) =>
      new URL(String(key), 'http://localhost').href;
    return {
      put: async (key: RequestInfo | URL, res: Response) => {
        const body = await res.text();
        if (options.failPut) {
          store.set(url(key), body.slice(0, 10)); // a partial write
          throw options.failPut;
        }
        store.set(url(key), body);
      },
      match: async (key: RequestInfo | URL) => {
        const body = store.get(url(key));
        return body === undefined ? undefined : new Response(body);
      },
      delete: async (key: RequestInfo | URL) => store.delete(url(key)),
      keys: async () => [...store.keys()].map((u) => new Request(u)),
    } as unknown as Cache;
  };
  return { caches: { open } as unknown as CacheStorage, stores };
}

/** CacheStorage.delete(name): drops the whole cache. */
const withDelete = (
  caches: CacheStorage,
  stores: Map<string, Map<string, string>>,
): CacheStorage =>
  ({
    open: caches.open.bind(caches),
    delete: async (name: string) => stores.delete(name),
  }) as unknown as CacheStorage;

const book = (id: number, chapters = 2): BookDownload => ({
  id,
  title: `Book ${id}`,
  author: { firstName: 'Elise', lastName: 'Rowan' },
  releaseDate: '2023-04-18',
  updatedAt: '2026-01-01T00:00:00.000Z',
  chapters: Array.from({ length: chapters }, (_, i) => ({
    position: i + 1,
    title: `Chapter ${i + 1}`,
    body: 'Text.\n\nMore text.',
  })),
});

const roomy = {
  estimate: async () => ({ quota: 500 * 1024 * 1024, usage: 1024 }),
  persisted: async () => false,
  persist: async () => true,
};

test('saves, reads, lists newest first and removes a book', async () => {
  const { caches } = fakeCaches();
  let t = Date.parse('2026-12-16T10:00:00Z');
  const deps: OfflineDeps = {
    caches,
    storage: roomy,
    now: () => new Date((t += 60_000)),
  };
  const first = await saveBook(deps, book(1));
  await saveBook(deps, book(2, 3));
  assert.equal(first.persisted, true);
  assert.ok(first.book.bytes > 0);

  const stored = await readBook(deps, 1);
  assert.equal(stored?.chapters[1].title, 'Chapter 2');
  assert.equal(stored?.bytes, first.book.bytes);
  assert.equal(
    stored?.bytes,
    new Blob([JSON.stringify(stored)]).size,
    'the recorded size is the size of what was stored'
  );

  const list = await listBooks(deps);
  assert.deepEqual(
    list.map((b) => [b.id, b.chapterCount]),
    [
      [2, 3],
      [1, 2],
    ]
  );

  assert.equal(await removeBook(deps, 1), true);
  assert.equal(await readBook(deps, 1), null);
  assert.deepEqual(
    (await listBooks(deps)).map((b) => b.id),
    [2]
  );
  assert.equal(await removeBook(deps, 1), false);
});

test('refuses a download that would leave less than the reserve free', async () => {
  const { caches, stores } = fakeCaches();
  const deps: OfflineDeps = {
    caches,
    storage: {
      estimate: async () => ({ quota: RESERVE_BYTES + 100, usage: 0 }),
      persisted: async () => false,
      persist: async () => false,
    },
  };
  await assert.rejects(saveBook(deps, book(1)), (error: unknown) => {
    assert.ok(error instanceof OfflineStorageError);
    assert.equal(error.reason, 'not-enough-space');
    assert.match(error.message, /Not enough space on this device/);
    assert.match(error.message, /about 5\.0 MB is free/);
    return true;
  });
  assert.equal(stores.get(DOWNLOADS_CACHE)?.size ?? 0, 0, 'nothing stored');
});

test('a quota error during the write leaves nothing half-saved', async () => {
  const quota = new Error('The quota has been exceeded.');
  quota.name = 'QuotaExceededError';
  const { caches, stores } = fakeCaches({ failPut: quota });
  const deps: OfflineDeps = { caches, storage: roomy };
  await assert.rejects(saveBook(deps, book(1)), /Not enough space/);
  assert.equal(
    stores
      .get(DOWNLOADS_CACHE)
      ?.has(new URL(entryUrl(1), 'http://localhost').href),
    false
  );
});

test('other write failures say offline saving is unavailable', async () => {
  const { caches } = fakeCaches({ failPut: new TypeError('nope') });
  await assert.rejects(
    saveBook({ caches, storage: roomy }, book(1)),
    (error: unknown) =>
      error instanceof OfflineStorageError && error.reason === 'unavailable'
  );
});

test('room check and sizes', () => {
  assert.deepEqual(roomFor(10, undefined), { ok: true, free: null });
  assert.deepEqual(roomFor(10, { quota: RESERVE_BYTES + 10, usage: 0 }), {
    ok: true,
    free: RESERVE_BYTES + 10,
  });
  assert.equal(roomFor(11, { quota: RESERVE_BYTES + 10, usage: 0 }).ok, false);
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2 KB');
  assert.equal(formatBytes(1.5 * 1024 * 1024), '1.5 MB');
});

test('clears every download', async () => {
  const { caches, stores } = fakeCaches();
  const deps: OfflineDeps = { caches: withDelete(caches, stores), storage: roomy };
  await saveBook(deps, book(1));
  await saveBook(deps, book(2));
  await clearDownloads(deps);
  assert.deepEqual(await listBooks(deps), []);
});

test('removes the copies whose rights are gone, and keeps the rest', async () => {
  const { caches } = fakeCaches();
  const deps: OfflineDeps = { caches, storage: roomy };
  for (const id of [1, 2, 3, 4]) await saveBook(deps, book(id));
  const asked: number[] = [];
  const removed = await dropWithdrawn(deps, async (id) => {
    asked.push(id);
    // 2: rights withdrawn; 3: could not tell (offline, server error).
    return id === 2 ? 'withdrawn' : id === 3 ? 'unknown' : 'allowed';
  });
  assert.deepEqual(removed, [2]);
  assert.deepEqual(asked.sort(), [1, 2, 3, 4]);
  assert.deepEqual(
    (await listBooks(deps)).map((b) => b.id).sort(),
    [1, 3, 4],
  );
});
