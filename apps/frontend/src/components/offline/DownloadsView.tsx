'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { Button } from '@forma/ui';
import {
  browserDeps,
  dropWithdrawn,
  formatBytes,
  listBooks,
  removeBook,
  type OfflineSummary,
} from '@/lib/offline';
import { checkRights } from '@/lib/offline-rights';

const linkClass =
  'inline-flex min-h-11 items-center text-forma-accent-text underline underline-offset-4';

type Usage = { usage: number; quota: number; persisted: boolean } | null;

/** The books kept on this device, with their size and a way to remove them. */
export function DownloadsView() {
  const params = useSearchParams();
  const [books, setBooks] = useState<OfflineSummary[] | null>(null);
  const [usage, setUsage] = useState<Usage>(null);
  const [unsupported, setUnsupported] = useState(false);
  const [offline, setOffline] = useState(params.get('offline') === '1');
  const [message, setMessage] = useState('');

  const refresh = useCallback(async () => {
    const deps = browserDeps();
    if (!deps) {
      setUnsupported(true);
      return;
    }
    const shown = await listBooks(deps);
    setBooks(shown);
    // Online: a title whose rights were withdrawn since the download goes.
    if (navigator.onLine) {
      const removed = await dropWithdrawn(deps, checkRights);
      if (removed.length > 0) {
        const titles = shown
          .filter((b) => removed.includes(b.id))
          .map((b) => `“${b.title}”`)
          .join(', ');
        setMessage(
          `Removed ${titles} from this device: its rights no longer allow offline reading.`,
        );
        setBooks(await listBooks(deps));
      }
    }
    const estimate = await deps.storage?.estimate?.();
    if (estimate?.quota !== undefined) {
      setUsage({
        usage: estimate.usage ?? 0,
        quota: estimate.quota,
        persisted: (await deps.storage?.persisted?.()) ?? false,
      });
    }
  }, []);

  useEffect(() => {
    void refresh();
    const update = () => setOffline(!navigator.onLine);
    if (!navigator.onLine) setOffline(true);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, [refresh]);

  const remove = async (book: OfflineSummary) => {
    const deps = browserDeps();
    if (!deps) return;
    await removeBook(deps, book.id);
    setMessage(`Removed “${book.title}” from this device.`);
    await refresh();
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="font-heading text-4xl">Downloads</h1>
      {offline && (
        <p className="mt-4 rounded-card bg-forma-accent-subtle p-4">
          You are offline. The books below are on this device and can be read
          without a connection.
        </p>
      )}
      {unsupported && (
        <p className="mt-4">
          This browser cannot keep books for offline reading.
        </p>
      )}
      {usage && (
        <p className="mt-4 text-forma-muted">
          Downloads and site data use {formatBytes(usage.usage)} of about{' '}
          {formatBytes(usage.quota)} available to BookVerse on this device.
          {usage.persisted
            ? ' The browser will keep them when space runs low.'
            : ' The browser may clear them if the device runs low on space.'}
        </p>
      )}
      <p role="status" className="mt-2 text-forma-muted">
        {message}
      </p>
      {books !== null && books.length === 0 && (
        <p className="mt-6">
          No books are downloaded yet. Open a book and choose{' '}
          <q>Download for offline reading</q> where its rights allow it.
        </p>
      )}
      {books !== null && books.length > 0 && (
        <ul
          className="mt-6 divide-y divide-forma-border"
          aria-label="Downloaded books"
        >
          {books.map((book) => (
            <li
              key={book.id}
              className="flex flex-wrap items-center gap-x-6 gap-y-2 py-4"
            >
              <div className="min-w-0 flex-1">
                <p className="font-heading text-xl">{book.title}</p>
                <p className="text-forma-muted">
                  {book.author
                    ? `${book.author.firstName} ${book.author.lastName} · `
                    : ''}
                  {book.chapterCount}{' '}
                  {book.chapterCount === 1 ? 'chapter' : 'chapters'} ·{' '}
                  {formatBytes(book.bytes)}
                </p>
              </div>
              <Link
                href={`/downloads/read?book=${book.id}&chapter=1`}
                className={linkClass}
              >
                Read<span className="sr-only"> {book.title}</span>
              </Link>
              <Button variant="ghost" onPress={() => remove(book)}>
                Remove<span className="sr-only"> {book.title}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
