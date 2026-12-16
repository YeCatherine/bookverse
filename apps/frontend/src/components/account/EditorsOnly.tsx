'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React from 'react';
import { useAccount } from './AccountProvider';

/**
 * Renders `children` (a catalog form) for an editor. Everyone else sees
 * why they cannot use it: signed-out visitors get a way to sign in, readers
 * are told only editors change the catalog. The API enforces the same rule.
 */
export function EditorsOnly({ children }: { children: React.ReactNode }) {
  const { status, account } = useAccount();
  const pathname = usePathname() ?? '/';
  if (status === 'signed-in' && account?.role === 'editor')
    return <>{children}</>;
  return (
    <div className="mx-auto max-w-md px-4 py-8">
      <h1 className="font-heading text-3xl text-forma-text">Catalog editing</h1>
      {status === 'loading' ? (
        <p role="status" className="mt-4 text-forma-muted">
          Checking your sign-in…
        </p>
      ) : status === 'signed-in' ? (
        <p className="mt-4 text-forma-text">
          Only editors can add, change or delete books and authors.
        </p>
      ) : (
        <p className="mt-4">
          <Link
            href={`/signin?next=${encodeURIComponent(pathname)}`}
            className="inline-flex min-h-11 items-center text-forma-accent-text underline underline-offset-4"
          >
            Sign in as an editor to change the catalog
          </Link>
        </p>
      )}
    </div>
  );
}
