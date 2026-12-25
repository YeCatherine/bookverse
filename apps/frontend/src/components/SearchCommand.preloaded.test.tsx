import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, expect, it, vi } from 'vitest';
import { loadPalette, SearchCommand } from './SearchCommand';

// Its own file, so React.lazy in SearchCommand starts fresh: a dialog opened
// by an earlier test would already have settled it.
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

beforeAll(async () => {
  // cmdk and Radix use browser APIs jsdom lacks.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
  Element.prototype.scrollIntoView ??= () => {};
  // What hovering or focusing the button does before the reader opens it.
  await loadPalette();
});

it('opens the dialog itself, not the loading stand-in, once its code has loaded', async () => {
  const user = userEvent.setup();
  render(<SearchCommand />);
  await user.keyboard('{Control>}k{/Control}');
  // No waiting: only the real dialog has a combobox. A stand-in shown here
  // would stay for at least 300 ms, React's minimum for a shown fallback.
  expect(screen.getByRole('combobox')).toHaveFocus();
});
