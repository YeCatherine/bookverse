'use client';
import Link from 'next/link';
import React, { useCallback, useEffect, useState } from 'react';
import { Button, Card, Input } from '@forma/ui';
import { apiResponseMessage } from '@/lib/api';
import { accountApi, type ReadingListSummary } from '@/lib/account';
import { RequestError } from '@/components/ui/RequestError';

const LOAD_ERROR = 'Your reading lists could not be loaded.';
const SAVE_ERROR = 'That change could not be saved. Try again.';

/** The signed-in reader's reading lists, with create and delete. */
export function LibraryLists() {
  const [lists, setLists] = useState<ReadingListSummary[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  const load = useCallback(() => {
    setLoadError(false);
    accountApi
      .get<ReadingListSummary[]>('/library/lists')
      .then(({ data }) => setLists(data))
      .catch(() => setLoadError(true));
  }, []);

  useEffect(load, [load]);

  const create = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    try {
      const { data } = await accountApi.post<{ id: number; name: string }>(
        '/library/lists',
        { name },
      );
      setName('');
      setStatus(`Created “${data.name}”.`);
      load();
    } catch (err) {
      setError(apiResponseMessage(err) ?? SAVE_ERROR);
    }
  };

  const remove = async (list: ReadingListSummary) => {
    setError(null);
    try {
      await accountApi.delete(`/library/lists/${list.id}`);
      setStatus(`Deleted “${list.name}”.`);
      load();
    } catch (err) {
      setError(apiResponseMessage(err) ?? SAVE_ERROR);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="font-heading text-3xl text-forma-text">Your library</h1>
      <p role="status" className="sr-only">
        {status}
      </p>
      {error && (
        <p role="alert" className="mt-4 text-forma-danger">
          {error}
        </p>
      )}
      <Card className="mt-6">
        <form onSubmit={create} className="flex flex-wrap items-end gap-4">
          <div className="min-w-60 flex-1">
            <Input
              label="New reading list"
              name="name"
              required
              maxLength={120}
              value={name}
              onChangeText={setName}
            />
          </div>
          <Button type="submit">Create list</Button>
        </form>
      </Card>
      {loadError ? (
        <RequestError message={LOAD_ERROR} onRetry={load} />
      ) : lists === null ? (
        <p className="mt-6 text-forma-muted">Loading your reading lists…</p>
      ) : lists.length === 0 ? (
        <p className="mt-6 text-forma-muted">
          No reading lists yet. Name one above, then add books from any book
          page.
        </p>
      ) : (
        <ul aria-label="Reading lists" className="mt-6 space-y-3">
          {lists.map((list) => (
            <li
              key={list.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-forma-border bg-forma-surface px-4 py-2"
            >
              <Link
                href={`/library/${list.id}`}
                className="inline-flex min-h-11 items-center font-heading text-xl text-forma-accent-text underline underline-offset-4"
              >
                {list.name}
              </Link>
              <span className="text-forma-muted">
                {list.bookCount} {list.bookCount === 1 ? 'book' : 'books'}
              </span>
              <Button
                variant="ghost"
                aria-label={`Delete ${list.name}`}
                onPress={() => remove(list)}
              >
                Delete
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
