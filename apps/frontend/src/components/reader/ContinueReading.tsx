'use client';
import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { useAccount } from '@/components/account/AccountProvider';
import { getProgress, placeHref, type Progress } from '@/lib/reading';

/**
 * For a signed-in reader with a saved place in this book: a link straight
 * back to it. Nothing for anyone else, or while it is unknown.
 */
export function ContinueReading({ bookId }: { bookId: number }) {
  const { status } = useAccount();
  const [progress, setProgress] = useState<Progress | null>(null);

  useEffect(() => {
    if (status !== 'signed-in') return;
    let current = true;
    getProgress(bookId)
      .then((saved) => current && setProgress(saved))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [bookId, status]);

  if (status !== 'signed-in' || !progress) return null;
  return (
    <Link
      href={placeHref(bookId, progress)}
      className="mt-4 inline-flex min-h-11 items-center rounded-control bg-forma-accent px-4 font-semibold text-forma-on-accent transition-colors duration-forma hover:bg-forma-accent-hover"
    >
      Continue reading: chapter {progress.chapter}
    </Link>
  );
}
