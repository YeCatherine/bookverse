'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React from 'react';
import { useAccount } from './AccountProvider';

/** Renders `children` for a signed-in reader, else a way to sign in. */
export function SignedInOnly({
  title,
  children,
}: {
  /** Heading shown while signed out or still checking. */
  title: string;
  children: React.ReactNode;
}) {
  const { status } = useAccount();
  const pathname = usePathname() ?? '/library';
  if (status === 'signed-in') return <>{children}</>;
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="font-heading text-3xl text-forma-text">{title}</h1>
      {status === 'loading' ? (
        <p role="status" className="mt-4 text-forma-muted">
          Checking your sign-in…
        </p>
      ) : (
        <p className="mt-4">
          <Link
            href={`/signin?next=${encodeURIComponent(pathname)}`}
            className="inline-flex min-h-11 items-center text-forma-accent-text underline underline-offset-4"
          >
            Sign in to see your reading lists
          </Link>
        </p>
      )}
    </div>
  );
}
