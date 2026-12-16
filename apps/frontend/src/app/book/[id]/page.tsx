import { ContinueReading } from '@/components/reader/ContinueReading';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import React from 'react';
import { BookCover } from '@/components/BookCover';
import { ShareLink } from '@/components/ShareLink';
import { AddToList } from '@/components/library/AddToList';
import { ChapterList } from '@/components/ui/ChapterList';
import { OfflineDownload } from '@/components/offline/OfflineDownload';
import { API_BASE_URL } from '@/lib/api';
import { authorName, getBook, SITE_URL } from '@/lib/server-api';
import type { Book } from '@/types/ContentItems';

type Params = { params: Promise<{ id: string }> };

/** "The Quiet Grove by Elise Rowan. 312 pages, released 2023-04-18." */
function describe(book: Book): string {
  const author = authorName(book.author);
  return (
    `${book.title}${author ? ` by ${author}` : ''}. ` +
    `${book.pageCount} pages, released ${book.releaseDate}.`
  );
}

/**
 * Title, description, canonical link and Open Graph data come only from
 * the book record, so the same book always gets the same metadata.
 */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const book = await getBook((await params).id);
  if (!book) return { title: 'Book not found' };
  const path = `/book/${book.id}`;
  const description = describe(book);
  const author = authorName(book.author);
  return {
    title: book.title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'book',
      title: book.title,
      description,
      url: path,
      siteName: 'BookVerse',
      releaseDate: book.releaseDate,
      authors: author ? [author] : undefined,
      images: [
        {
          url: `${API_BASE_URL}/book/${book.id}/cover.svg`,
          width: 400,
          height: 600,
          alt: `Cover of ${book.title}`,
        },
      ],
    },
  };
}

/** schema.org Book data for search engines and link previews. */
function structuredData(book: Book) {
  const author = authorName(book.author);
  return {
    '@context': 'https://schema.org',
    '@type': 'Book',
    name: book.title,
    url: `${SITE_URL}/book/${book.id}`,
    image: `${API_BASE_URL}/book/${book.id}/cover.svg`,
    numberOfPages: book.pageCount,
    datePublished: book.releaseDate,
    ...(author ? { author: { '@type': 'Person', name: author } } : {}),
  };
}

/** JSON for a <script> element: "<" escaped so no text can close it. */
const scriptJson = (value: unknown) =>
  JSON.stringify(value).replace(/</g, '\\u003c');

/** A book, rendered on the server with its author and cover. */
export default async function BookPage({ params }: Params) {
  const book = await getBook((await params).id);
  if (!book) notFound();
  const author = authorName(book.author);

  return (
    <article className="mx-auto max-w-4xl px-4 py-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: scriptJson(structuredData(book)) }}
      />
      <div className="grid gap-8 sm:grid-cols-[200px_1fr]">
        <BookCover id={book.id} title={book.title} width={200} priority />
        <div>
          <p className="font-heading text-sm font-semibold uppercase tracking-widest text-forma-accent-text">
            Book
          </p>
          <h1 className="mt-2 font-heading text-4xl">{book.title}</h1>
          {book.author && (
            <p className="mt-2 text-xl italic text-forma-muted">
              <Link
                href={`/author/${book.author.id}`}
                className="underline-offset-4 hover:text-forma-accent-text hover:underline"
              >
                {author}
              </Link>
            </p>
          )}
          {/* A calendar day from the API, shown as is: converting it to a
              Date would move it to the previous day west of UTC. */}
          <p className="mt-4">Release date: {book.releaseDate}</p>
          <p className="text-forma-muted">{book.pageCount} pages</p>
          <ShareLink url={`${SITE_URL}/book/${book.id}`} title={book.title} />
          <AddToList bookId={book.id} title={book.title} />
          <ContinueReading bookId={book.id} />
          <ChapterList bookId={book.id} />
          <OfflineDownload
            bookId={book.id}
            title={book.title}
            offlineAllowed={book.offlineAllowed === true}
          />
        </div>
      </div>
    </article>
  );
}
