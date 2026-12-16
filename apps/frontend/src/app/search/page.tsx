import type { Metadata } from 'next';
import Link from 'next/link';
import React from 'react';
import { Button, Input, Select } from '@forma/ui';
import { BookResultList } from '@/components/BookResultList';
import { parseSearch, recoverySuggestions, searchHref } from '@/lib/search';
import {
  type AuthorOption,
  type BookCard,
  getAuthorOptions,
  getDiscoverBooks,
  type SearchResult,
  searchBooks,
} from '@/lib/server-api';

export const metadata: Metadata = {
  title: 'Search books',
  description: 'Find books by title, author or release year.',
  alternates: { canonical: '/search' },
};

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const linkClass =
  'inline-flex min-h-11 items-center text-forma-accent-text underline underline-offset-4';

/**
 * Search, rendered on the server from the address: a GET form, so results
 * can be bookmarked and shared, and it works before scripts load.
 */
export default async function SearchPage({ searchParams }: Props) {
  const { filter, errors, after } = parseSearch(await searchParams);
  const active = Object.keys(filter).length > 0;

  let authors: AuthorOption[] = [];
  let result: SearchResult | null = null;
  let failed = false;
  const problems = [...errors];
  try {
    authors = await getAuthorOptions();
    if (active && errors.length === 0) {
      const search = await searchBooks(filter, after);
      result = search.result;
      if (search.userError) problems.push(search.userError);
    }
  } catch {
    failed = true;
  }

  let fallback: BookCard[] = [];
  if (result && result.totalCount === 0) {
    fallback = await getDiscoverBooks(4).catch(() => []);
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="font-heading text-4xl text-forma-text">Search books</h1>
      <form
        role="search"
        aria-label="Books"
        action="/search"
        method="get"
        className="mt-6 grid gap-4 rounded-card border border-forma-border bg-forma-surface p-4 sm:grid-cols-2"
      >
        <div className="sm:col-span-2">
          <Input
            label="Title or author"
            name="q"
            type="search"
            maxLength={100}
            defaultValue={filter.query ?? ''}
          />
        </div>
        <Select
          label="Author"
          name="author"
          defaultValue={filter.authorId ? String(filter.authorId) : ''}
          options={[
            { value: '', label: 'Any author' },
            ...authors.map((a) => ({
              value: String(a.id),
              label: `${a.firstName} ${a.lastName}`,
            })),
          ]}
        />
        <div className="grid grid-cols-2 gap-4">
          <Input
            label="Released from"
            name="from"
            type="number"
            inputMode="numeric"
            min={1}
            max={9999}
            hint="Year"
            defaultValue={
              filter.releasedFrom ? String(filter.releasedFrom) : ''
            }
          />
          <Input
            label="Released up to"
            name="to"
            type="number"
            inputMode="numeric"
            min={1}
            max={9999}
            hint="Year"
            defaultValue={filter.releasedTo ? String(filter.releasedTo) : ''}
          />
        </div>
        <div className="sm:col-span-2">
          <Button type="submit">Search</Button>
        </div>
      </form>

      {failed ? (
        <p role="alert" className="mt-6 text-forma-danger">
          Search is not available right now.{' '}
          <Link href={searchHref(filter, after)} className={linkClass}>
            Try again
          </Link>
        </p>
      ) : problems.length > 0 ? (
        <div role="alert" className="mt-6 text-forma-danger">
          <p>Check the search:</p>
          <ul className="list-disc pl-6">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </div>
      ) : !result ? (
        <p className="mt-6 text-forma-muted">
          Search by title or author name, narrow by author or release year, or{' '}
          <Link href="/book" className={linkClass}>
            browse all books
          </Link>
          .
        </p>
      ) : result.totalCount === 0 ? (
        <section aria-labelledby="no-results" className="mt-8">
          <h2 id="no-results" className="font-heading text-2xl">
            No books match this search
          </h2>
          <p className="mt-2">Try a broader search:</p>
          <ul className="mt-2">
            {recoverySuggestions(filter, authors).map((s) => (
              <li key={s.href}>
                <Link href={s.href} className={linkClass}>
                  {s.label}
                </Link>
              </li>
            ))}
          </ul>
          {fallback.length > 0 && (
            <>
              <h2 className="mt-8 font-heading text-2xl">
                Or start with one of these
              </h2>
              <BookResultList books={fallback} label="Suggested books" />
            </>
          )}
        </section>
      ) : (
        <section aria-labelledby="results" className="mt-8">
          <h2 id="results" className="font-heading text-2xl">
            {`${result.totalCount} ${
              result.totalCount === 1 ? 'book' : 'books'
            } found`}
          </h2>
          <BookResultList books={result.books} label="Search results" />
          {result.hasNextPage && result.endCursor && (
            <Link
              href={searchHref(filter, result.endCursor)}
              className={`mt-6 ${linkClass}`}
            >
              More results
            </Link>
          )}
        </section>
      )}
    </div>
  );
}
