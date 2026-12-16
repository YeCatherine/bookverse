import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import React from 'react';
import { BookCover } from '@/components/BookCover';
import { searchHref } from '@/lib/search';
import { getAuthorProfile, SITE_URL } from '@/lib/server-api';

type Params = { params: Promise<{ id: string }> };

const linkClass =
  'inline-flex min-h-11 items-center text-forma-accent-text underline underline-offset-4';

const count = (n: number) => `${n} ${n === 1 ? 'book' : 'books'}`;

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const author = await getAuthorProfile((await params).id);
  if (!author) return { title: 'Author not found' };
  const name = `${author.firstName} ${author.lastName}`;
  const path = `/author/${author.id}`;
  const description = `${name}: ${count(author.bookCount)} on BookVerse.`;
  return {
    title: name,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'profile',
      title: name,
      description,
      url: path,
      siteName: 'BookVerse',
      firstName: author.firstName,
      lastName: author.lastName,
    },
  };
}

/** JSON for a <script> element: "<" escaped so no text can close it. */
const scriptJson = (value: unknown) =>
  JSON.stringify(value).replace(/</g, '\\u003c');

/** An author's profile with their books, rendered on the server. */
export default async function AuthorPage({ params }: Params) {
  const author = await getAuthorProfile((await params).id);
  if (!author) notFound();
  const name = `${author.firstName} ${author.lastName}`;
  const books = [...author.books].sort((a, b) =>
    b.releaseDate.localeCompare(a.releaseDate),
  );

  return (
    <article className="mx-auto max-w-5xl px-4 py-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: scriptJson({
            '@context': 'https://schema.org',
            '@type': 'Person',
            name,
            givenName: author.firstName,
            familyName: author.lastName,
            url: `${SITE_URL}/author/${author.id}`,
          }),
        }}
      />
      <p className="font-heading text-sm font-semibold uppercase tracking-widest text-forma-accent-text">
        Author
      </p>
      <h1 className="mt-2 font-heading text-4xl text-forma-text">{name}</h1>
      <p className="mt-2 text-forma-muted">{count(author.bookCount)}</p>
      <p className="mt-2 flex flex-wrap gap-x-6">
        {books.length > 0 && (
          <Link
            href={searchHref({ authorId: author.id })}
            className={linkClass}
          >
            Search {name}’s books
          </Link>
        )}
        <Link href={`/author/${author.id}/edit`} className={linkClass}>
          Edit author
        </Link>
      </p>

      <section aria-labelledby="author-books" className="mt-8">
        <h2 id="author-books" className="font-heading text-2xl">
          Books by {name}
        </h2>
        {books.length === 0 ? (
          <p className="mt-4 text-forma-muted">
            No books yet.{' '}
            <Link href="/book/create" className={linkClass}>
              Add a book
            </Link>
          </p>
        ) : (
          <>
            {author.bookCount > books.length && (
              <p className="mt-4 text-forma-muted">
                Showing {books.length} of {author.bookCount}.{' '}
                <Link
                  href={searchHref({ authorId: author.id })}
                  className={linkClass}
                >
                  Search all of {name}’s books
                </Link>
              </p>
            )}
            <ul className="mt-6 grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
              {books.map((book, index) => (
                <li key={book.id}>
                  <Link href={`/book/${book.id}`} className="group block">
                    <BookCover
                      id={book.id}
                      title={book.title}
                      width={240}
                      priority={index < 4}
                      className="h-auto w-full"
                    />
                    <span className="mt-3 block font-heading text-lg text-forma-text group-hover:text-forma-accent-text group-hover:underline">
                      {book.title}
                    </span>
                  </Link>
                  <span className="block text-sm text-forma-muted">
                    Released {book.releaseDate}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </article>
  );
}
