import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReadingListView } from './ReadingListView';

const api = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
}));
vi.mock('@/lib/account', () => ({ accountApi: api }));

const item = (position: number, id: number, title: string) => ({
  position,
  addedAt: '2026-12-01T00:00:00Z',
  book: { id, title, author: null },
});
const list = {
  id: 7,
  name: 'Winter',
  kind: null,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  items: [
    item(0, 1, 'The Quiet Grove'),
    item(1, 2, 'The Cedar Letters'),
    item(2, 3, 'Harbour Lights'),
  ],
};

const titles = () =>
  within(screen.getByRole('list', { name: 'Books on this list' }))
    .getAllByRole('listitem')
    .map((li) => li.querySelector('a')?.textContent);

describe('ReadingListView reordering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: list });
  });

  it('shows the new order at once and saves it', async () => {
    let settle!: (v: unknown) => void;
    api.put.mockReturnValue(new Promise((r) => (settle = r)));
    render(<ReadingListView id="7" />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Move down: The Quiet Grove' }),
    );
    expect(titles()).toEqual([
      'The Cedar Letters',
      'The Quiet Grove',
      'Harbour Lights',
    ]);
    expect(api.put).toHaveBeenCalledWith('/library/lists/7/order', {
      bookIds: [2, 1, 3],
    });
    settle({
      data: { ...list, items: [list.items[1], list.items[0], list.items[2]] },
    });
    await waitFor(() =>
      expect(screen.queryByRole('alert')).not.toBeInTheDocument(),
    );
  });

  it('keeps focus on the button that moved the book', async () => {
    api.put.mockResolvedValue({ data: list });
    render(<ReadingListView id="7" />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Move down: The Quiet Grove' }),
    );
    expect(
      screen.getByRole('button', { name: 'Move down: The Quiet Grove' }),
    ).toHaveFocus();
  });

  it('returns to the last saved order when the save fails', async () => {
    api.put.mockRejectedValue({ response: { status: 500 } });
    render(<ReadingListView id="7" />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Move down: The Quiet Grove' }),
    );
    expect(
      await screen.findByText(
        /could not be saved, so the list is back in its last saved order/,
      ),
    ).toBeInTheDocument();
    expect(titles()).toEqual([
      'The Quiet Grove',
      'The Cedar Letters',
      'Harbour Lights',
    ]);
  });

  it('reloads the current order when the list changed elsewhere', async () => {
    api.put.mockRejectedValue({ response: { status: 409 } });
    const elsewhere = {
      ...list,
      items: [list.items[2], list.items[0], list.items[1]],
    };
    api.get
      .mockResolvedValueOnce({ data: list })
      .mockResolvedValueOnce({ data: elsewhere });
    render(<ReadingListView id="7" />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Move down: The Quiet Grove' }),
    );
    expect(
      await screen.findByText(/changed somewhere else/),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(titles()).toEqual([
        'Harbour Lights',
        'The Quiet Grove',
        'The Cedar Letters',
      ]),
    );
  });
});
