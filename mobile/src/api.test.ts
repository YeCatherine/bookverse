import { afterEach, describe, expect, it, vi } from 'vitest';
import { EMPTY, mayKeepOffline, withBooks } from './model';

vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

afterEach(() => vi.unstubAllGlobals());

describe('the book list from the API', () => {
  it('carries the offline-reading right through to what the store keeps', async () => {
    // The API's own shape: a page of books with the editor's offline flag.
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        reply({
          data: [
            { id: 1, title: 'Open', releaseDate: null, offlineAllowed: true },
            {
              id: 2,
              title: 'Online only',
              releaseDate: '2020-01-01',
              offlineAllowed: false,
            },
          ],
        })
      )
    );
    const { listBooks } = await import('./api');
    const books = await listBooks();

    // Chapter text kept earlier survives only for the title that allows it.
    const kept = withBooks(
      {
        ...EMPTY,
        text: {
          '1:1': { id: 1, position: 1, title: 'One', body: 'text' },
          '2:1': { id: 2, position: 1, title: 'One', body: 'text' },
        },
      },
      books
    );
    expect(mayKeepOffline(kept, 1)).toBe(true);
    expect(mayKeepOffline(kept, 2)).toBe(false);
    expect(Object.keys(kept.text)).toEqual(['1:1']);
  });
});
