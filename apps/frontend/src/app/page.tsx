import Link from 'next/link';
import React from 'react';
import { Button, Input } from '@forma/ui';
import { BookCover } from '@/components/BookCover';
import { API_BASE_URL } from '@/lib/api';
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

/** Three covers fanned beside the heading: decoration, the list below links them. */
const fan = [
  'left-0 top-8 -rotate-6',
  'right-0 top-8 rotate-6',
  'left-1/2 top-0 z-10 -translate-x-1/2',
];
const HeroBooks = ({ books }: { books: BookCard[] }) => (
  <div aria-hidden="true" className="relative hidden h-80 w-96 lg:block">
    {books.map((book, index) => (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        key={book.id}
        src={`${API_BASE_URL}/book/${book.id}/cover.svg`}
        alt=""
        width={184}
        height={276}
        decoding="async"
        className={`absolute rounded-card shadow-2xl ring-1 ring-[#c9a45c]/40 ${fan[index]}`}
      />
    ))}
  </div>
);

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
    <>
      <div className="bv-hero">
        <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-14 lg:grid-cols-[1fr_auto] lg:py-20">
          <div>
            <p className="bv-eyebrow">Discover</p>
            <h1 className="mt-3 font-heading text-4xl font-semibold sm:text-6xl">
              Find your next book
            </h1>
            <p className="mt-4 max-w-md text-lg leading-relaxed text-[#e9dcc6]">
              Read here or on your phone. Your place, highlights and notes come
              with you.
            </p>
            {/* The panel is dark in both themes, so its fields use the dark tokens. */}
            <form
              role="search"
              aria-label="Books"
              action="/search"
              method="get"
              data-forma-brand="bookverse"
              data-forma-theme="dark"
              className="mt-8 flex max-w-xl flex-wrap items-end gap-4"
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
            <Link
              href="/shelves"
              className="mt-6 inline-flex min-h-11 items-center text-lg text-[#e6c684] underline decoration-1 underline-offset-8"
            >
              Walk along the shelves in 3D
            </Link>
          </div>
          {books && books.length >= 3 && (
            <HeroBooks books={books.slice(0, 3)} />
          )}
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-4 py-12">
        <section aria-labelledby="catalogue-heading">
          <h2
            id="catalogue-heading"
            className="bv-rule font-heading text-3xl font-semibold text-forma-text"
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
            <ul className="mt-8 grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-4">
              {books.map((book, index) => (
                <li key={book.id}>
                  <Link href={`/book/${book.id}`} className="group block">
                    <BookCover
                      id={book.id}
                      title={book.title}
                      width={240}
                      priority={index < EAGER_COVERS}
                      className="bv-lift h-auto w-full"
                    />
                    <span className="mt-4 block font-heading text-lg font-semibold leading-snug text-forma-text group-hover:text-forma-accent-text group-hover:underline">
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
    </>
  );
}
