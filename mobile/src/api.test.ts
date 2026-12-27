import { afterEach, describe, expect, it, vi } from 'vitest';
import { EMPTY, mayKeepOffline, RequestError, withBooks } from './model';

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

describe('a catalogue longer than one page', () => {
  const book = (id: number) => ({
    id,
    title: `Book ${id}`,
    releaseDate: null,
    offlineAllowed: true,
  });
  /** Answers like GET /book: `total` books, at most 100 a page. */
  const serve = (total: number, failOn?: number) =>
    vi.fn(async (url: string) => {
      const query = new URL(url).searchParams;
      const page = Number(query.get('page'));
      const limit = Math.min(Number(query.get('limit')), 100);
      if (page === failOn) return reply({ statusCode: 500 }, 500);
      const ids = Array.from({ length: total }, (_, i) => i + 1);
      return reply({
        data: ids.slice((page - 1) * limit, page * limit).map(book),
        count: total,
        currentPage: page,
        totalPages: Math.ceil(total / limit),
      });
    });

  it('lists every book, so a late title can be kept offline', async () => {
    const fetched = serve(230);
    vi.stubGlobal('fetch', fetched);
    const { listBooks } = await import('./api');
    const books = await listBooks();
    expect(books.map((b) => b.id)).toEqual(
      Array.from({ length: 230 }, (_, i) => i + 1)
    );
    expect(fetched).toHaveBeenCalledTimes(3);
    expect(mayKeepOffline(withBooks(EMPTY, books), 230)).toBe(true);
  });

  it('gives no partial list when a page fails: a missing title reads as withdrawn', async () => {
    vi.stubGlobal('fetch', serve(230, 2));
    const { listBooks } = await import('./api');
    await expect(listBooks()).rejects.toMatchObject({ status: 500 });
  });
});

describe('what counts as the API refusing a request', () => {
  const place = { chapter: 1, paragraph: 0, offset: 0 };
  const failure = async (response: Response) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response)
    );
    const { syncApi } = await import('./api');
    return syncApi.saveProgress(1, place).catch((e: unknown) => e);
  };

  it('marks an answer in the API error shape (statusCode)', async () => {
    const e = await failure(
      reply({ statusCode: 400, message: 'chapter does not exist' }, 400)
    );
    expect(e).toBeInstanceOf(RequestError);
    expect(e).toMatchObject({ status: 400, fromApi: true });
  });

  it('does not mark a 4xx page from a portal or proxy', async () => {
    const e = await failure(
      new Response('<html>Log in</html>', { status: 403 })
    );
    expect(e).toMatchObject({ status: 403, fromApi: false });
    const json = await failure(reply({ message: 'blocked' }, 403));
    expect(json).toMatchObject({ status: 403, fromApi: false });
  });
});
