// @vitest-environment jsdom
import { act, createElement } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  store: { unreadable: true, reload: async () => undefined as void },
}));
vi.mock('./store', () => ({ useStore: () => h.store }));
vi.mock('./Screen', () => ({
  Screen: (p: { children: ReactNode }) => createElement('main', {}, p.children),
}));
vi.mock('@forma/ui/native', () => ({
  ErrorState: (p: { title: string; onRetry: () => void }) =>
    createElement('button', { onClick: p.onRetry }, p.title),
}));

import { StorageGate } from './StorageGate';

it('offers a retry instead of the app while the device storage cannot be read', async () => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  h.store.reload = vi.fn(async () => undefined);
  const page = document.createElement('div');
  const root = createRoot(page);
  const show = () =>
    act(async () => root.render(createElement(StorageGate, null, 'the app')));

  await show();
  expect(page.textContent).toBe('Your saved data could not be opened');
  page.querySelector('button')!.click();
  expect(h.store.reload).toHaveBeenCalledOnce();

  h.store = { ...h.store, unreadable: false };
  await show();
  expect(page.textContent).toBe('the app');
  await act(async () => root.unmount());
});
