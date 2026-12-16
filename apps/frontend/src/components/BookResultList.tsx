import Link from 'next/link';
import React from 'react';
import { BookCover } from '@/components/BookCover';
import { authorName, type BookCard } from '@/lib/server-api';

/** Books as a list of small covers with title, author and release day. */
export function BookResultList({
  books,
  label,
}: {
  books: BookCard[];
  label: string;
}) {
  return (
    <ul aria-label={label} className="mt-6 space-y-4">
      {books.map((book) => (
        <li
          key={book.id}
          className="flex gap-4 rounded-card border border-forma-border bg-forma-surface p-3"
        >
          <BookCover id={book.id} title={book.title} width={64} />
          <div>
            <Link
              href={`/book/${book.id}`}
              className="inline-flex min-h-11 items-center font-heading text-xl text-forma-accent-text underline underline-offset-4"
            >
              {book.title}
            </Link>
            {book.author && (
              <p className="italic text-forma-muted">
                <Link
                  href={`/author/${book.author.id}`}
                  className="inline-flex min-h-6 items-center underline-offset-4 hover:text-forma-accent-text hover:underline"
                >
                  {authorName(book.author)}
                </Link>
              </p>
            )}
            <p className="text-sm text-forma-muted">
              Released {book.releaseDate}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
