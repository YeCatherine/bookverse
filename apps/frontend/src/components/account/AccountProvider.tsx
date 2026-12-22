'use client';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { type Account, accountApi } from '@/lib/account';
import { browserDeps, claimDownloads, clearDownloads } from '@/lib/offline';

type AccountState =
  | { status: 'loading'; account: null }
  | { status: 'signed-out'; account: null }
  | { status: 'signed-in'; account: Account };

type AccountContextValue = AccountState & {
  signIn: (email: string, password: string) => Promise<Account>;
  signUp: (
    email: string,
    displayName: string,
    password: string,
  ) => Promise<Account>;
  signOut: () => Promise<void>;
};

const AccountContext = createContext<AccountContextValue | null>(null);

/** Another account's downloads do not carry over to this one. */
async function claimForAccount(account: Account): Promise<void> {
  try {
    await claimDownloads(browserDeps(), window.localStorage, account.id);
  } catch {
    // No storage or no cache access: nothing to remember or to clear.
  }
}

/**
 * Knows who is signed in. It asks the API once per page load (the session
 * cookie is httpOnly, so only the API can tell) and updates on sign-in
 * and sign-out.
 */
export function AccountProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AccountState>({
    status: 'loading',
    account: null,
  });

  useEffect(() => {
    let active = true;
    // /auth/session answers 200 either way, so a signed-out visit does not
    // log a failed request in every visitor's console.
    accountApi
      .get<{ account: Account | null }>('/auth/session')
      .then(async ({ data }) => {
        if (data.account) await claimForAccount(data.account);
        if (!active) return;
        setState(
          data.account
            ? { status: 'signed-in', account: data.account }
            : { status: 'signed-out', account: null },
        );
      })
      .catch(() => {
        // If the API cannot be reached the reader is treated as signed out,
        // and signing in reports the failure.
        if (active) setState({ status: 'signed-out', account: null });
      });
    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const { data } = await accountApi.post<Account>('/auth/login', {
      email,
      password,
    });
    await claimForAccount(data);
    setState({ status: 'signed-in', account: data });
    return data;
  }, []);

  const signUp = useCallback(
    async (email: string, displayName: string, password: string) => {
      const { data } = await accountApi.post<Account>('/auth/register', {
        email,
        displayName,
        password,
      });
      await claimForAccount(data);
      setState({ status: 'signed-in', account: data });
      return data;
    },
    [],
  );

  const signOut = useCallback(async () => {
    await accountApi.post('/auth/logout');
    // Downloads belong to this browser, not the account: they go with the session.
    const deps = browserDeps();
    if (deps) await clearDownloads(deps).catch(() => undefined);
    setState({ status: 'signed-out', account: null });
  }, []);

  const value = useMemo(
    () => ({ ...state, signIn, signUp, signOut }),
    [state, signIn, signUp, signOut],
  );
  return (
    <AccountContext.Provider value={value}>{children}</AccountContext.Provider>
  );
}

export function useAccount(): AccountContextValue {
  const value = useContext(AccountContext);
  if (!value) throw new Error('useAccount needs an AccountProvider');
  return value;
}
