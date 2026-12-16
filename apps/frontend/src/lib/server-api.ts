import { cache } from 'react';
import { API_BASE_URL } from '@/lib/api';
import type { Book } from '@/types/ContentItems';

/**
 * Base URL for requests made by the Next.js server while rendering. It is
 * the browser's API URL unless API_INTERNAL_BASE_URL names a closer one
 * (for example a private network address in a deployment).
 */
export const SERVER_API_BASE_URL = (
  process.env.API_INTERNAL_BASE_URL || API_BASE_URL
).replace(/\/+$/, '');

/**
 * The public address of this site, for canonical links and share
 * metadata. NEXT_PUBLIC_SITE_URL in production; the dev server otherwise.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3030'
).replace(/\/+$/, '');

/** The API answered with an error or could not be reached. */
export class ApiUnavailableError extends Error {
  constructor(what: string, cause?: unknown) {
    super(`The catalogue could not load ${what}.`, { cause });
    this.name = 'ApiUnavailableError';
  }
}

async function getJson<T>(path: string, what: string): Promise<T | null> {
  let res: Response;
  try {
    // Catalogue data changes through the editorial screens, so every
    // render asks the API instead of serving a cached copy.
    res = await fetch(`${SERVER_API_BASE_URL}${path}`, { cache: 'no-store' });
  } catch (error) {
    throw new ApiUnavailableError(what, error);
  }
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new ApiUnavailableError(what, res.status);
  return (await res.json()) as T;
}

/**
 * One book with its author, or null when there is no such book (an id
 * that is not a positive integer counts as missing). Cached per request,
 * so the page and its metadata share one API call.
 */
export const getBook = cache(async (id: string): Promise<Book | null> => {
  if (!/^[1-9]\d{0,9}$/.test(id)) return null;
  return getJson<Book>(`/book/${id}`, 'this book');
});

/** A book as Discover shows it. */
export type BookCard = {
  id: number;
  title: string;
  releaseDate: string;
  author: { id: number; firstName: string; lastName: string } | null;
};

const DISCOVER_QUERY = `query Discover($first: Int!) {
  books(first: $first) {
    edges { node { id title releaseDate author { id firstName lastName } } }
  }
}`;

type DiscoverResult = {
  data?: {
    books: {
      edges: {
        node: BookCard;
      }[];
    };
  };
  errors?: unknown[];
};

/** The first `first` books of the catalogue with their authors (GraphQL). */
export async function getDiscoverBooks(first = 12): Promise<BookCard[]> {
  let res: Response;
  try {
    res = await fetch(`${SERVER_API_BASE_URL}/graphql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: DISCOVER_QUERY, variables: { first } }),
      cache: 'no-store',
    });
  } catch (error) {
    throw new ApiUnavailableError('the books', error);
  }
  const result = (await res.json().catch(() => ({}))) as DiscoverResult;
  if (!res.ok || !result.data || result.errors) {
    throw new ApiUnavailableError('the books', result.errors ?? res.status);
  }
  return result.data.books.edges.map(({ node }) => node);
}

/** "Elise Rowan", or null for a book without an author. */
export const authorName = (author: Book['author'] | BookCard['author']) =>
  author ? `${author.firstName} ${author.lastName}` : null;
