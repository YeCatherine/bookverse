'use client';
import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { Button, Select } from '@forma/ui';
import { apiResponseMessage } from '@/lib/api';
import { accountApi, type ReadingListSummary } from '@/lib/account';
import { useAccount } from '@/components/account/AccountProvider';

const linkClass =
  'inline-flex min-h-11 items-center text-forma-accent-text underline underline-offset-4';

/** Lets a signed-in reader put this book on one of their lists. */
export function AddToList({
  bookId,
  title,
}: {
  bookId: number;
  title: string;
}) {
  const { status } = useAccount();
  const [lists, setLists] = useState<ReadingListSummary[] | null>(null);
  const [listId, setListId] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status !== 'signed-in') return;
    accountApi
      .get<ReadingListSummary[]>('/library/lists')
      .then(({ data }) => {
        setLists(data);
        if (data.length > 0) setListId(String(data[0].id));
      })
      .catch(() => setError('Your reading lists could not be loaded.'));
  }, [status]);

  if (status === 'loading') return null;
  if (status === 'signed-out') {
    return (
      <p className="mt-6">
        <Link
          href={`/signin?next=${encodeURIComponent(`/book/${bookId}`)}`}
          className={linkClass}
        >
          Sign in to save this book to a reading list
        </Link>
      </p>
    );
  }

  const add = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setMessage('');
    const list = lists?.find((l) => String(l.id) === listId);
    if (!list) return;
    try {
      await accountApi.put(`/library/lists/${list.id}/books/${bookId}`);
      setMessage(
        list.kind
          ? `Put “${title}” on your ${list.name} shelf.`
          : `Added “${title}” to ${list.name}.`,
      );
    } catch (err) {
      setError(
        apiResponseMessage(err) ?? 'The book could not be added. Try again.',
      );
    }
  };

  return (
    <section aria-labelledby="add-to-list" className="mt-6">
      <h2 id="add-to-list" className="font-heading text-xl">
        Save to a shelf or list
      </h2>
      {error && (
        <p role="alert" className="mt-2 text-forma-danger">
          {error}
        </p>
      )}
      {lists !== null && lists.length === 0 ? (
        <p className="mt-2">
          <Link href="/library" className={linkClass}>
            Create a reading list first
          </Link>
        </p>
      ) : (
        lists && (
          <form onSubmit={add} className="mt-2 flex flex-wrap items-end gap-4">
            <div className="min-w-48">
              <Select
                label="Shelf or list"
                options={lists.map((l) => ({
                  value: String(l.id),
                  label: l.kind ? `Shelf: ${l.name}` : l.name,
                }))}
                value={listId}
                onValueChange={setListId}
              />
            </div>
            <Button type="submit" variant="secondary">
              Add to list
            </Button>
          </form>
        )
      )}
      <p role="status" className="mt-2 text-forma-muted">
        {message}
      </p>
    </section>
  );
}
