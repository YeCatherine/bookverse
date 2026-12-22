'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import React, { useEffect, useMemo, useState } from 'react';
import { Button } from '@forma/ui';
import { Reader } from '@/components/reader/Reader';
import {
  browserDeps,
  readBook,
  removeBook,
  type OfflineBook,
} from '@/lib/offline';
import { checkRights } from '@/lib/offline-rights';

const linkClass =
  'inline-flex min-h-11 items-center text-forma-accent-text underline underline-offset-4';

/**
 * Reads a downloaded book from this device. Chapter changes stay on this
 * page (the address is updated in place), so no server is needed.
 */
export function OfflineReader() {
  const params = useSearchParams();
  const bookId = Number(params.get('book'));
  const [book, setBook] = useState<OfflineBook | null | undefined>(undefined);
  // Title of a copy removed because its rights were withdrawn, to say why.
  const [withdrawn, setWithdrawn] = useState<string | null>(null);
  const [position, setPosition] = useState(
    Math.max(1, Number(params.get('chapter')) || 1),
  );

  useEffect(() => {
    const deps = browserDeps();
    if (!deps || !Number.isInteger(bookId) || bookId <= 0) {
      setBook(null);
      return;
    }
    readBook(deps, bookId)
      .then(async (stored) => {
        setBook(stored);
        // Online: rights withdrawn since the download end the offline copy.
        if (stored && navigator.onLine) {
          if ((await checkRights(bookId)) === 'withdrawn') {
            await removeBook(deps, bookId);
            setWithdrawn(stored.title);
            setBook(null);
          }
        }
      })
      .catch(() => setBook(null));
  }, [bookId]);

  const chapter = book?.chapters.find((c) => c.position === position);
  const paragraphs = useMemo(
    () => (chapter ? chapter.body.split(/\n\s*\n/) : []),
    [chapter],
  );

  const go = (next: number) => {
    setPosition(next);
    window.history.replaceState(
      null,
      '',
      `/downloads/read?book=${bookId}&chapter=${next}`,
    );
    window.scrollTo(0, 0);
  };

  if (book === undefined) return null;
  if (book === null || !chapter) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="font-heading text-3xl">Not on this device</h1>
        <p className="mt-4">
          {book === null
            ? withdrawn !== null
              ? `The publisher withdrew offline reading of “${withdrawn}”, so it was removed from this device.`
              : 'This book is not downloaded on this device.'
            : `“${book.title}” has no chapter ${position}.`}
        </p>
        <p className="mt-2">
          <Link href="/downloads" className={linkClass}>
            Go to your downloads
          </Link>
        </p>
      </div>
    );
  }

  const previous = book.chapters.find((c) => c.position === position - 1);
  const next = book.chapters.find((c) => c.position === position + 1);
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <p className="text-forma-muted">
        <Link href="/downloads" className={linkClass}>
          Downloads
        </Link>{' '}
        · {book.title} · read from this device
      </p>
      <Reader
        heading={`Chapter ${chapter.position}: ${chapter.title}`}
        paragraphs={paragraphs}
      >
        <nav
          aria-label="Chapters"
          className="mt-8 flex flex-wrap justify-between gap-4"
        >
          {previous ? (
            <Button variant="secondary" onPress={() => go(previous.position)}>
              Previous: {previous.title}
            </Button>
          ) : (
            <span />
          )}
          {next && (
            <Button variant="secondary" onPress={() => go(next.position)}>
              Next: {next.title}
            </Button>
          )}
        </nav>
      </Reader>
    </div>
  );
}
