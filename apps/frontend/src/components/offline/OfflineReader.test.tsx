import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { entryUrl, type OfflineBook, type Rights } from '@/lib/offline';
import { OfflineReader } from './OfflineReader';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('book=2&chapter=1'),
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
  chapters: [{ position: 1, title: 'One', body: 'Text of the chapter.' }],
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

describe('a downloaded book whose rights were withdrawn', () => {
  it('is removed when the reader opens it online, and says why', async () => {
    const caches = install([stored(2)]);
    rights.checkRights.mockImplementation(
      async (): Promise<Rights> => 'withdrawn',
    );
    render(<OfflineReader />);
    await waitFor(() => expect(caches.store.size).toBe(0));
    expect(
      (await screen.findByText(/withdrew offline reading/)).textContent,
    ).toMatch(/Book 2/);
    expect(screen.queryByText(/is not downloaded on this device/)).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Go to your downloads' }),
    ).toBeTruthy();
  });

  it('is read as usual while offline, or when the answer is unknown', async () => {
    online = false;
    const caches = install([stored(2)]);
    rights.checkRights.mockResolvedValue('withdrawn');
    const { unmount } = render(<OfflineReader />);
    await screen.findByText(/Text of the chapter/);
    expect(rights.checkRights).not.toHaveBeenCalled();
    expect(caches.store.size).toBe(1);
    unmount();

    online = true;
    rights.checkRights.mockResolvedValue('unknown');
    render(<OfflineReader />);
    await screen.findByText(/Text of the chapter/);
    await waitFor(() => expect(rights.checkRights).toHaveBeenCalledTimes(1));
    expect(caches.store.size).toBe(1);
  });

  it('keeps the plain message for a book that was never downloaded', async () => {
    install([]);
    render(<OfflineReader />);
    await screen.findByText('This book is not downloaded on this device.');
    expect(screen.queryByText(/withdrew/)).toBeNull();
  });
});
