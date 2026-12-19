'use client';
import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { Button } from '@forma/ui';
import { api, apiResponseMessage } from '@/lib/api';
import {
  browserDeps,
  formatBytes,
  OfflineStorageError,
  readBook,
  removeBook,
  saveBook,
  type BookDownload,
} from '@/lib/offline';

type State =
  | { kind: 'checking' }
  | { kind: 'unsupported' }
  | { kind: 'absent' }
  | { kind: 'saving' }
  | { kind: 'saved'; bytes: number };

const linkClass =
  'inline-flex min-h-11 items-center text-forma-accent-text underline underline-offset-4';

/**
 * "Download for offline reading" on a book's page. Titles whose rights do
 * not allow it say so instead of offering the button.
 */
export function OfflineDownload({
  bookId,
  title,
  offlineAllowed,
}: {
  bookId: number;
  title: string;
  offlineAllowed: boolean;
}) {
  const [state, setState] = useState<State>({ kind: 'checking' });
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const deps = browserDeps();
    if (!deps) {
      setState({ kind: 'unsupported' });
      return;
    }
    readBook(deps, bookId)
      .then((book) =>
        setState(
          book ? { kind: 'saved', bytes: book.bytes } : { kind: 'absent' },
        ),
      )
      .catch(() => setState({ kind: 'unsupported' }));
  }, [bookId]);

  if (!offlineAllowed) {
    return (
      <section aria-labelledby="offline-reading" className="mt-6">
        <h2 id="offline-reading" className="font-heading text-xl">
          Offline reading
        </h2>
        <p className="mt-2 text-forma-muted">
          Online only: the rights for this title do not allow downloads.
        </p>
      </section>
    );
  }

  const download = async () => {
    const deps = browserDeps();
    if (!deps) return;
    setError(null);
    setMessage('');
    setState({ kind: 'saving' });
    try {
      // Downloads need the reader's session cookie (the API is another origin).
      const { data } = await api.get<BookDownload>(`/book/${bookId}/download`, {
        withCredentials: true,
      });
      const { book, persisted } = await saveBook(deps, data);
      setState({ kind: 'saved', bytes: book.bytes });
      setMessage(
        `Saved “${title}” on this device (${formatBytes(book.bytes)}).` +
          (persisted
            ? ''
            : ' The browser may clear it if the device runs low on space.'),
      );
    } catch (err) {
      setState({ kind: 'absent' });
      setError(
        err instanceof OfflineStorageError
          ? err.message
          : apiResponseMessage(err) ??
              'The book could not be downloaded. Check your connection and try again.',
      );
    }
  };

  const remove = async () => {
    const deps = browserDeps();
    if (!deps) return;
    await removeBook(deps, bookId);
    setState({ kind: 'absent' });
    setMessage(`Removed the downloaded copy of “${title}”.`);
  };

  return (
    <section aria-labelledby="offline-reading" className="mt-6">
      <h2 id="offline-reading" className="font-heading text-xl">
        Offline reading
      </h2>
      {error && (
        <p role="alert" className="mt-2 text-forma-danger">
          {error}
        </p>
      )}
      {state.kind === 'unsupported' && (
        <p className="mt-2 text-forma-muted">
          This browser cannot keep books for offline reading.
        </p>
      )}
      {(state.kind === 'absent' || state.kind === 'saving') && (
        <div className="mt-2">
          <Button
            variant="secondary"
            loading={state.kind === 'saving'}
            onPress={download}
          >
            Download for offline reading
          </Button>
        </div>
      )}
      {state.kind === 'saved' && (
        <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2">
          <span>On this device · {formatBytes(state.bytes)}</span>
          <Link
            href={`/downloads/read?book=${bookId}&chapter=1`}
            className={linkClass}
          >
            Read offline
          </Link>
          <Button variant="ghost" onPress={remove}>
            Remove download
          </Button>
        </div>
      )}
      <p role="status" className="mt-2 text-forma-muted">
        {message}
      </p>
    </section>
  );
}
