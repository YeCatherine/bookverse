'use client';
import Link from 'next/link';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Card, Input } from '@forma/ui';
import { apiResponseMessage, isNotFound } from '@/lib/api';
import { accountApi, type ReadingList } from '@/lib/account';
import { movedMessage, moveItem } from '@/lib/reorder';
import { RequestError } from '@/components/ui/RequestError';

const SAVE_ERROR = 'That change could not be saved. Try again.';
const ORDER_ERROR =
  'The new order could not be saved, so the list is back in its last saved order.';
const ORDER_STALE =
  'This list changed somewhere else, so it now shows its current order.';

type Direction = 'up' | 'down';

/**
 * One of the reader's shelves or lists: its books, reorder, rename and
 * remove. A new order shows at once and is saved in the background; if
 * the save fails, the list returns to the last order the server accepted.
 */
export function ReadingListView({ id }: { id: string }) {
  const [list, setList] = useState<ReadingList | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [dragging, setDragging] = useState<number | null>(null);
  // The last list the server confirmed, to roll back to.
  const saved = useRef<ReadingList | null>(null);
  // Only the newest order request may settle the list.
  const orderRequest = useRef(0);
  // Where focus goes after a move re-renders the list.
  const pendingFocus = useRef<{ bookId: number; direction: Direction } | null>(
    null,
  );
  const listRef = useRef<HTMLOListElement>(null);

  const accept = useCallback((data: ReadingList) => {
    saved.current = data;
    setList(data);
  }, []);

  const load = useCallback(() => {
    setLoadError(null);
    accountApi
      .get<ReadingList>(`/library/lists/${id}`)
      .then(({ data }) => {
        accept(data);
        setName(data.name);
      })
      .catch((err) =>
        setLoadError(
          isNotFound(err)
            ? 'Reading list not found.'
            : 'This reading list could not be loaded.',
        ),
      );
  }, [id, accept]);

  useEffect(load, [load]);

  useEffect(() => {
    const target = pendingFocus.current;
    if (!target || !listRef.current) return;
    pendingFocus.current = null;
    const item = listRef.current.querySelector<HTMLElement>(
      `[data-book-id="${target.bookId}"]`,
    );
    // Stay on the same button; at either end it is disabled, so use the other.
    const button =
      item?.querySelector<HTMLButtonElement>(
        `button[data-move="${target.direction}"]:not([disabled])`,
      ) ??
      item?.querySelector<HTMLButtonElement>(
        'button[data-move]:not([disabled])',
      );
    button?.focus();
  }, [list]);

  const saveOrder = async (next: ReadingList, message: string) => {
    setError(null);
    setList(next);
    setStatus(message);
    const request = ++orderRequest.current;
    try {
      const { data } = await accountApi.put<ReadingList>(
        `/library/lists/${id}/order`,
        { bookIds: next.items.map(({ book }) => book.id) },
      );
      saved.current = data;
      if (request === orderRequest.current) setList(data);
    } catch (err) {
      if (request !== orderRequest.current) return;
      const stale =
        (err as { response?: { status?: number } }).response?.status === 409;
      setError(stale ? ORDER_STALE : ORDER_ERROR);
      setStatus('');
      if (stale) load();
      else setList(saved.current);
    }
  };

  const move = (from: number, to: number, direction?: Direction) => {
    if (!list || to < 0 || to >= list.items.length || from === to) return;
    const items = moveItem(list.items, from, to);
    const { book } = list.items[from];
    if (direction) pendingFocus.current = { bookId: book.id, direction };
    void saveOrder(
      { ...list, items },
      movedMessage(book.title, to, items.length),
    );
  };

  const rename = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    try {
      const { data } = await accountApi.patch<ReadingList>(
        `/library/lists/${id}`,
        { name },
      );
      accept(data);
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
      accept(data);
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

  const total = list?.items.length ?? 0;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <BackToLibrary />
      {list?.kind && <p className="text-forma-muted">Shelf</p>}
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
          {!list.kind && (
            <Card className="mt-6">
              <form
                onSubmit={rename}
                className="flex flex-wrap items-end gap-4"
              >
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
          )}
          {total === 0 ? (
            <p className="mt-6 text-forma-muted">
              No books here yet. Add one from{' '}
              <Link
                href="/book"
                className="text-forma-accent-text underline underline-offset-4"
              >
                the books page
              </Link>
              .
            </p>
          ) : (
            <>
              {total > 1 && (
                <p id="reorder-hint" className="mt-6 text-forma-muted">
                  Drag a book by its handle, or use Move up and Move down, to
                  change the order.
                </p>
              )}
              <ol
                ref={listRef}
                aria-label="Books on this list"
                className="mt-4 space-y-3"
              >
                {list.items.map(({ book }, index) => (
                  <li
                    key={book.id}
                    data-book-id={book.id}
                    onDragOver={(event) => {
                      if (dragging !== null) event.preventDefault();
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      if (dragging !== null) move(dragging, index);
                      setDragging(null);
                    }}
                    className={`flex flex-wrap items-center gap-4 rounded-card border bg-forma-surface px-4 py-2 ${
                      dragging === index
                        ? 'border-forma-accent-text'
                        : 'border-forma-border'
                    }`}
                  >
                    {total > 1 && (
                      <span
                        draggable
                        aria-hidden="true"
                        title="Drag to reorder"
                        data-testid={`drag-${book.id}`}
                        onDragStart={(event) => {
                          event.dataTransfer.effectAllowed = 'move';
                          event.dataTransfer.setData('text/plain', book.title);
                          setDragging(index);
                        }}
                        onDragEnd={() => setDragging(null)}
                        className="cursor-grab select-none px-1 text-2xl text-forma-muted"
                      >
                        ⠿
                      </span>
                    )}
                    <span className="min-w-48 flex-1">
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
                    {total > 1 && (
                      <span className="flex gap-2">
                        <Button
                          variant="ghost"
                          data-move="up"
                          aria-label={`Move up: ${book.title}`}
                          aria-describedby="reorder-hint"
                          disabled={index === 0}
                          onPress={() => move(index, index - 1, 'up')}
                        >
                          Move up
                        </Button>
                        <Button
                          variant="ghost"
                          data-move="down"
                          aria-label={`Move down: ${book.title}`}
                          aria-describedby="reorder-hint"
                          disabled={index === total - 1}
                          onPress={() => move(index, index + 1, 'down')}
                        >
                          Move down
                        </Button>
                      </span>
                    )}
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
            </>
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
