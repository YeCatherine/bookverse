import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DOWNLOADS_CACHE } from '@/lib/offline';
import { AccountProvider, useAccount } from './AccountProvider';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@/lib/account', () => ({ accountApi: api }));

const account = {
  id: 7,
  email: 'reader@example.test',
  displayName: 'Reader',
  role: 'reader' as const,
};

function SignOut() {
  const { status, signOut } = useAccount();
  return (
    <>
      <p>{status}</p>
      <button onClick={() => void signOut().catch(() => undefined)}>
        Sign out
      </button>
    </>
  );
}

const deleted = vi.fn(async () => true);

beforeEach(() => {
  api.get.mockResolvedValue({ data: { account } });
  api.post.mockResolvedValue({ data: null });
  deleted.mockClear();
  Object.defineProperty(window, 'caches', {
    configurable: true,
    value: { delete: deleted, open: vi.fn() },
  });
});

afterEach(() => {
  vi.clearAllMocks();
  Reflect.deleteProperty(window, 'caches');
});

describe('signing out', () => {
  it('removes the books downloaded on this device', async () => {
    render(
      <AccountProvider>
        <SignOut />
      </AccountProvider>,
    );
    await screen.findByText('signed-in');
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await screen.findByText('signed-out');
    expect(api.post).toHaveBeenCalledWith('/auth/logout');
    expect(deleted).toHaveBeenCalledWith(DOWNLOADS_CACHE);
  });

  it('keeps the downloads when the API could not end the session', async () => {
    api.post.mockRejectedValueOnce(new Error('offline'));
    render(
      <AccountProvider>
        <SignOut />
      </AccountProvider>,
    );
    await screen.findByText('signed-in');
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    expect(deleted).not.toHaveBeenCalled();
    expect(screen.getByText('signed-in')).toBeTruthy();
  });
});
