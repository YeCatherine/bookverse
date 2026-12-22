import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DOWNLOADS_CACHE, LAST_ACCOUNT_KEY } from '@/lib/offline';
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

function SignIn() {
  const { status, account, signIn } = useAccount();
  return (
    <>
      <p>{status}</p>
      <p>{account ? `account ${account.id}` : 'no account'}</p>
      <button onClick={() => void signIn('b@example.test', 'pw')}>
        Sign in
      </button>
    </>
  );
}

const deleted = vi.fn(async () => true);

beforeEach(() => {
  api.get.mockResolvedValue({ data: { account } });
  api.post.mockResolvedValue({ data: null });
  deleted.mockClear();
  window.localStorage.clear();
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

describe('downloads left by another account', () => {
  const other = { ...account, id: 8, email: 'b@example.test' };

  it('are removed when a different account signs in, even if the first session just expired', async () => {
    // Account 7 signed in here earlier; its session ended without a sign-out.
    window.localStorage.setItem(LAST_ACCOUNT_KEY, '7');
    api.get.mockResolvedValue({ data: { account: null } });
    api.post.mockResolvedValue({ data: other });
    render(
      <AccountProvider>
        <SignIn />
      </AccountProvider>,
    );
    await screen.findByText('signed-out');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await screen.findByText('account 8');
    expect(deleted).toHaveBeenCalledWith(DOWNLOADS_CACHE);
    expect(window.localStorage.getItem(LAST_ACCOUNT_KEY)).toBe('8');
  });

  it('stay when the same account signs in again', async () => {
    window.localStorage.setItem(LAST_ACCOUNT_KEY, '8');
    api.get.mockResolvedValue({ data: { account: null } });
    api.post.mockResolvedValue({ data: other });
    render(
      <AccountProvider>
        <SignIn />
      </AccountProvider>,
    );
    await screen.findByText('signed-out');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await screen.findByText('account 8');
    expect(deleted).not.toHaveBeenCalled();
  });

  it('are removed when the session found at page load belongs to another account', async () => {
    window.localStorage.setItem(LAST_ACCOUNT_KEY, '9');
    render(
      <AccountProvider>
        <SignIn />
      </AccountProvider>,
    );
    await screen.findByText('account 7');
    expect(deleted).toHaveBeenCalledWith(DOWNLOADS_CACHE);
    expect(window.localStorage.getItem(LAST_ACCOUNT_KEY)).toBe('7');
  });

  it('are not removed the first time an account is seen on this browser', async () => {
    render(
      <AccountProvider>
        <SignIn />
      </AccountProvider>,
    );
    await screen.findByText('account 7');
    expect(deleted).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(LAST_ACCOUNT_KEY)).toBe('7');
  });
});
