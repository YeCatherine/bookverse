import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShareLink } from './ShareLink';

const url = 'http://localhost:3030/book/1';

function setNavigator(parts: Partial<Navigator>) {
  for (const [key, value] of Object.entries(parts)) {
    Object.defineProperty(navigator, key, { value, configurable: true });
  }
}

afterEach(() => {
  setNavigator({ share: undefined, clipboard: undefined } as never);
});

describe('ShareLink', () => {
  it('opens the system share sheet when there is one', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    setNavigator({ share });
    render(<ShareLink url={url} title="The Quiet Grove" />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Share this book' }),
    );
    expect(share).toHaveBeenCalledWith({ title: 'The Quiet Grove', url });
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('says nothing when the reader closes the share sheet', async () => {
    const writeText = vi.fn();
    setNavigator({
      share: vi
        .fn()
        .mockRejectedValue(
          Object.assign(new Error('x'), { name: 'AbortError' }),
        ),
      clipboard: { writeText } as never,
    });
    render(<ShareLink url={url} title="The Quiet Grove" />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Share this book' }),
    );
    expect(writeText).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('copies the link when there is no share sheet', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setNavigator({ clipboard: { writeText } as never });
    render(<ShareLink url={url} title="The Quiet Grove" />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Share this book' }),
    );
    expect(writeText).toHaveBeenCalledWith(url);
    expect(screen.getByRole('status')).toHaveTextContent('Link copied.');
  });

  it('shows the link to copy by hand when the clipboard is refused', async () => {
    setNavigator({
      clipboard: {
        writeText: vi.fn().mockRejectedValue(new Error('denied')),
      } as never,
    });
    render(<ShareLink url={url} title="The Quiet Grove" />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Share this book' }),
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'Copy the link below.',
    );
    expect(screen.getByRole('textbox', { name: 'Link' })).toHaveValue(url);
  });
});
