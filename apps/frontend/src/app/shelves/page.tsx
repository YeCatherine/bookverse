import type { Metadata } from 'next';
import Link from 'next/link';
import React from 'react';
import { Shelves } from '@/components/shelves/Shelves';
import { API_BASE_URL } from '@/lib/api';
import { authorName, getShelf } from '@/lib/server-api';

export const metadata: Metadata = {
  title: 'The shelves',
  description: 'Walk along the catalogue as a bookcase in 3D.',
};

type Props = { searchParams: Promise<{ after?: string | string[] }> };

/** The catalogue as a bookcase, one case of books per page. */
export default async function ShelvesPage({ searchParams }: Props) {
  const { after: asked } = await searchParams;
  const after = typeof asked === 'string' && asked ? asked : undefined;
  const shelf = await getShelf(after).catch(() => null);

  return (
    <div className="bv-hero bv-stage">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
        <p className="bv-eyebrow">The library</p>
        <h1 className="mt-3 font-heading text-4xl font-semibold sm:text-5xl">
          Walk along the shelves
        </h1>
        <p className="mb-8 mt-3 max-w-xl text-lg text-[#e9dcc6]">
          Pick a book from the case, or choose it from the list below.
        </p>
        {shelf === null ? (
          <p role="alert">
            The shelves could not be loaded right now.{' '}
            <Link href="/shelves" className="underline underline-offset-4">
              Try again
            </Link>
          </p>
        ) : shelf.books.length === 0 ? (
          <p>This case is empty.</p>
        ) : (
          <Shelves
            key={after ?? 'first'}
            books={shelf.books.map((book) => ({
              id: book.id,
              title: book.title,
              author: authorName(book.author),
              pageCount: book.pageCount,
              cover: `${API_BASE_URL}/book/${book.id}/cover.svg`,
            }))}
          />
        )}
        {shelf && (after || shelf.next) && (
          <nav
            aria-label="Bookcases"
            className="mt-10 flex min-h-11 flex-wrap items-center justify-between gap-4"
          >
            <span>{shelf.totalCount} books in the library</span>
            <span className="flex gap-6">
              {after && (
                <Link
                  href="/shelves"
                  className="py-3 underline underline-offset-4"
                >
                  First case
                </Link>
              )}
              {shelf.next && (
                <Link
                  href={`/shelves?after=${encodeURIComponent(shelf.next)}`}
                  className="py-3 underline underline-offset-4"
                >
                  Next case
                </Link>
              )}
            </span>
          </nav>
        )}
      </div>
    </div>
  );
}
