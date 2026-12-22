import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { entryUrl, type OfflineBook, type Rights } from '@/lib/offline';
import { DownloadsView } from './DownloadsView';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
}));
const rights = vi.hoisted(() => ({ checkRights: vi.fn() }));
vi.mock('@/lib/offline-rights', () => rights);

/** One Cache Storage cache in memory, holding the downloaded books. */
function fakeCaches(books: OfflineBook[]) {
  const store = new Map(
    books.map((b) => [new URL(entryUrl(b.id), 'http://localhost').href, b]),
  );
  const cache = {
    keys: async () => Array.from(store.keys()).map((u) => new Request(u)),
    match: async (key: string) => {
      const book = store.get(new URL(key, 'http://localhost').href);
      return book ? new Response(JSON.stringify(book)) : undefined;
    },
    delete: async (key: string) =>
      store.delete(new URL(key, 'http://localhost').href),
  };
  return { open: async () => cache, delete: async () => true, store };
}

const stored = (id: number): OfflineBook => ({
  id,
  title: `Book ${id}`,
  author: null,
  releaseDate: '2023-04-18',
  updatedAt: '2026-01-01T00:00:00.000Z',
  downloadedAt: '2026-12-01T00:00:00.000Z',
  bytes: 2048,
  chapters: [{ position: 1, title: 'One', body: 'Text.' }],
});

let online = true;
beforeEach(() => {
  online = true;
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);
});
afterEach(() => {
  vi.restoreAllMocks();
  rights.checkRights.mockReset();
  Reflect.deleteProperty(window, 'caches');
});

const install = (books: OfflineBook[]) => {
  const caches = fakeCaches(books);
  Object.defineProperty(window, 'caches', {
    configurable: true,
    value: caches,
  });
  return caches;
};

describe('downloads whose rights were withdrawn', () => {
  it('are removed when the reader is online', async () => {
    const caches = install([stored(1), stored(2)]);
    rights.checkRights.mockImplementation(
      async (id: number): Promise<Rights> =>
        id === 2 ? 'withdrawn' : 'allowed',
    );
    render(<DownloadsView />);
    await waitFor(() => expect(caches.store.size).toBe(1));
    await waitFor(() =>
      expect(screen.queryAllByText('Book 2')).toHaveLength(0),
    );
    expect(screen.queryAllByText('Book 1').length).toBeGreaterThan(0);
    expect(screen.getByRole('status').textContent).toMatch(/Book 2/);
  });

  it('stay while offline, and when the answer is unknown', async () => {
    online = false;
    const caches = install([stored(1), stored(2)]);
    rights.checkRights.mockResolvedValue('withdrawn');
    const { unmount } = render(<DownloadsView />);
    await screen.findAllByText('Book 2');
    expect(rights.checkRights).not.toHaveBeenCalled();
    expect(caches.store.size).toBe(2);
    unmount();

    online = true;
    rights.checkRights.mockResolvedValue('unknown');
    render(<DownloadsView />);
    await screen.findAllByText('Book 2');
    await waitFor(() => expect(rights.checkRights).toHaveBeenCalledTimes(2));
    expect(caches.store.size).toBe(2);
  });
});
