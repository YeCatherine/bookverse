import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { loadPalette, SearchCommand } from './SearchCommand';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

beforeAll(async () => {
  // cmdk and Radix use browser APIs jsdom lacks.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
  Element.prototype.scrollIntoView ??= () => {};
  // Load the dialog's code first, as hovering the button does. Otherwise the
  // first test waited for the chunk and for React to swap out the loading
  // stand-in, which on a busy machine took longer than findBy's 1 s. Typing
  // while the chunk is still loading is tested in
  // packages/e2e/tests/fullstack/search-palette.spec.ts.
  await loadPalette();
});

const books = [
  {
    id: 1,
    title: 'Salt and Stone',
    releaseDate: '2001-02-03',
    author: { id: 4, firstName: 'Mara', lastName: 'Quill' },
  },
  {
    id: 2,
    title: 'Salt Marsh Letters',
    releaseDate: '1999-01-01',
    author: { id: 5, firstName: 'Ivo', lastName: 'Penn' },
  },
];

const answer = (body: unknown, ok = true) =>
  Promise.resolve({ ok, json: () => Promise.resolve(body) } as Response);

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  push.mockReset();
  fetchMock = vi.fn(() =>
    answer({ data: { books: { edges: books.map((node) => ({ node })) } } }),
  );
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('SearchCommand', () => {
  it('opens with Ctrl+K and gives focus back to the button on Escape', async () => {
    const user = userEvent.setup();
    render(<SearchCommand />);
    await user.keyboard('{Control>}k{/Control}');
    const dialog = await screen.findByRole('dialog', { name: 'Search books' });
    expect(dialog).toBeVisible();
    expect(await screen.findByRole('combobox')).toHaveFocus();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: /search books/i })).toHaveFocus();
  });

  it('searches the catalog as you type and opens the chosen book', async () => {
    const user = userEvent.setup();
    render(<SearchCommand />);
    await user.click(screen.getByRole('button', { name: /search books/i }));
    await user.type(await screen.findByRole('combobox'), 'salt');
    expect(
      await screen.findByRole('option', { name: /Salt and Stone/ }),
    ).toHaveTextContent('Mara Quill');
    const sent = JSON.parse(fetchMock.mock.calls.at(-1)![1].body);
    expect(sent.variables).toEqual({ filter: { query: 'salt' }, first: 6 });
    await user.keyboard('{Enter}');
    expect(push).toHaveBeenCalledWith('/book/1');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('offers the full results page for the words typed', async () => {
    const user = userEvent.setup();
    render(<SearchCommand />);
    await user.click(screen.getByRole('button', { name: /search books/i }));
    await user.type(await screen.findByRole('combobox'), 'salt marsh');
    await user.click(
      await screen.findByRole('option', {
        name: /All results for “salt marsh”/,
      }),
    );
    expect(push).toHaveBeenCalledWith('/search?q=salt+marsh');
  });

  it('says so when the catalog cannot be reached', async () => {
    fetchMock.mockImplementation(() =>
      Promise.reject(new TypeError('offline')),
    );
    const user = userEvent.setup();
    render(<SearchCommand />);
    await user.click(screen.getByRole('button', { name: /search books/i }));
    await user.type(await screen.findByRole('combobox'), 'salt');
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Search is unavailable right now',
      ),
    );
  });
});
