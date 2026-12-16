import Link from 'next/link';
import React from 'react';
import { Button, Input } from '@forma/ui';
import { BookCover } from '@/components/BookCover';
import { authorName, type BookCard, getDiscoverBooks } from '@/lib/server-api';

const sections = [
  {
    href: '/book',
    title: 'Books',
    description: 'Browse the catalogue and open a book to start reading.',
  },
  {
    href: '/author',
    title: 'Authors',
    description: 'Meet the writers behind every title on the shelf.',
  },
];

/** Covers in the first row load at once; the rest when scrolled near. */
const EAGER_COVERS = 4;

/**
 * Discover, rendered on the server: the catalogue's books arrive in the
 * HTML, so they show before any script runs and links can be shared.
 */
export default async function Home() {
  let books: BookCard[] | null;
  try {
    books = await getDiscoverBooks(12);
  } catch {
    books = null;
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <p className="text-sm font-semibold uppercase tracking-widest text-forma-accent-text">
        Discover
      </p>
      <h1 className="mt-2 font-heading text-4xl text-forma-text sm:text-5xl">
        Find your next book
      </h1>
      <form
        role="search"
        aria-label="Books"
        action="/search"
        method="get"
        className="mt-6 flex max-w-xl flex-wrap items-end gap-4"
      >
        <div className="min-w-60 flex-1">
          <Input
            label="Title or author"
            name="q"
            type="search"
            maxLength={100}
          />
        </div>
        <Button type="submit">Search</Button>
      </form>

      <section aria-labelledby="catalogue-heading" className="mt-10">
        <h2
          id="catalogue-heading"
          className="font-heading text-2xl text-forma-text"
        >
          From the catalogue
        </h2>
        {books === null ? (
          <p role="alert" className="mt-4 text-forma-danger">
            The catalogue could not be loaded right now.{' '}
            <Link
              href="/"
              className="text-forma-accent-text underline underline-offset-4"
            >
              Try again
            </Link>
          </p>
        ) : books.length === 0 ? (
          <p className="mt-4 text-forma-muted">
            No books yet.{' '}
            <Link
              href="/book/create"
              className="text-forma-accent-text underline underline-offset-4"
            >
              Add the first one
            </Link>
          </p>
        ) : (
          <ul className="mt-6 grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
            {books.map((book, index) => (
              <li key={book.id}>
                <Link href={`/book/${book.id}`} className="group block">
                  <BookCover
                    id={book.id}
                    title={book.title}
                    width={240}
                    priority={index < EAGER_COVERS}
                    className="h-auto w-full transition-shadow duration-forma group-hover:shadow-lg"
                  />
                  <span className="mt-3 block font-heading text-lg text-forma-text group-hover:text-forma-accent-text group-hover:underline">
                    {book.title}
                  </span>
                </Link>
                {book.author && (
                  <span className="block italic text-forma-muted">
                    {authorName(book.author)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <ul className="mt-12 grid gap-6 sm:grid-cols-2">
        {sections.map((section) => (
          <li key={section.href}>
            <Link
              href={section.href}
              className="group block rounded-card border border-forma-border bg-forma-surface p-6 transition-shadow duration-forma hover:shadow-md"
            >
              <h2 className="font-heading text-2xl text-forma-text">
                {section.title}{' '}
                <span
                  aria-hidden="true"
                  className="inline-block text-forma-accent-text transition-transform duration-forma group-hover:translate-x-1 motion-reduce:transform-none"
                >
                  →
                </span>
              </h2>
              <p className="mt-2 text-forma-muted">{section.description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
