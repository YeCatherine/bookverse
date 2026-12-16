'use client';
import Link from 'next/link';
import React, { useCallback, useEffect, useState } from 'react';
import { Button, Card, Input } from '@forma/ui';
import { apiResponseMessage, isNotFound } from '@/lib/api';
import { accountApi, type ReadingList } from '@/lib/account';
import { RequestError } from '@/components/ui/RequestError';

const SAVE_ERROR = 'That change could not be saved. Try again.';

/** One of the reader's lists: its books, rename and remove. */
export function ReadingListView({ id }: { id: string }) {
  const [list, setList] = useState<ReadingList | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  const load = useCallback(() => {
    setLoadError(null);
    accountApi
      .get<ReadingList>(`/library/lists/${id}`)
      .then(({ data }) => {
        setList(data);
        setName(data.name);
      })
      .catch((err) =>
        setLoadError(
          isNotFound(err)
            ? 'Reading list not found.'
            : 'This reading list could not be loaded.',
        ),
      );
  }, [id]);

  useEffect(load, [load]);

  const rename = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    try {
      const { data } = await accountApi.patch<ReadingList>(
        `/library/lists/${id}`,
        { name },
      );
      setList(data);
      setStatus(`Renamed to “${data.name}”.`);
    } catch (err) {
      setError(apiResponseMessage(err) ?? SAVE_ERROR);
    }
  };

  const removeBook = async (bookId: number, title: string) => {
    setError(null);
    try {
      const { data } = await accountApi.delete<ReadingList>(
        `/library/lists/${id}/books/${bookId}`,
      );
      setList(data);
      setStatus(`Removed “${title}”.`);
    } catch (err) {
      setError(apiResponseMessage(err) ?? SAVE_ERROR);
    }
  };

  if (loadError) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <h1 className="font-heading text-3xl text-forma-text">Reading list</h1>
        <RequestError message={loadError} onRetry={load} />
        <BackToLibrary />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <BackToLibrary />
      <h1 className="font-heading text-3xl text-forma-text">
        {list?.name ?? 'Reading list'}
      </h1>
      <p role="status" className="sr-only">
        {status}
      </p>
      {error && (
        <p role="alert" className="mt-4 text-forma-danger">
          {error}
        </p>
      )}
      {list && (
        <>
          <Card className="mt-6">
            <form onSubmit={rename} className="flex flex-wrap items-end gap-4">
              <div className="min-w-60 flex-1">
                <Input
                  label="List name"
                  name="name"
                  required
                  maxLength={120}
                  value={name}
                  onChangeText={setName}
                />
              </div>
              <Button type="submit" variant="secondary">
                Rename
              </Button>
            </form>
          </Card>
          {list.items.length === 0 ? (
            <p className="mt-6 text-forma-muted">
              No books on this list yet. Add one from{' '}
              <Link
                href="/book"
                className="text-forma-accent-text underline underline-offset-4"
              >
                the books page
              </Link>
              .
            </p>
          ) : (
            <ol aria-label="Books on this list" className="mt-6 space-y-3">
              {list.items.map(({ book }) => (
                <li
                  key={book.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-forma-border bg-forma-surface px-4 py-2"
                >
                  <span>
                    <Link
                      href={`/book/${book.id}`}
                      className="inline-flex min-h-11 items-center font-heading text-xl text-forma-accent-text underline underline-offset-4"
                    >
                      {book.title}
                    </Link>
                    {book.author && (
                      <span className="ml-2 italic text-forma-muted">
                        {book.author.firstName} {book.author.lastName}
                      </span>
                    )}
                  </span>
                  <Button
                    variant="ghost"
                    aria-label={`Remove ${book.title} from this list`}
                    onPress={() => removeBook(book.id, book.title)}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </div>
  );
}

const BackToLibrary = () => (
  <Link
    href="/library"
    className="mb-2 inline-flex min-h-11 items-center text-forma-accent-text underline underline-offset-4"
  >
    Back to your library
  </Link>
);
