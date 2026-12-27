import { cache } from 'react';
import { API_BASE_URL } from '@/lib/api';
import { CASE_SIZE } from '@/lib/shelf-layout';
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

/** The first `first` books of the catalogue with their authors (GraphQL). */
export async function getDiscoverBooks(first = 12): Promise<BookCard[]> {
  const { data } = await graphql<{ books: { edges: { node: BookCard }[] } }>(
    'Discover',
    DISCOVER_QUERY,
    { first },
    'the books',
  );
  if (!data) throw new ApiUnavailableError('the books');
  return data.books.edges.map(({ node }) => node);
}

/** "Elise Rowan", or null for a book without an author. */
export const authorName = (author: Book['author'] | BookCard['author']) =>
  author ? `${author.firstName} ${author.lastName}` : null;

/** POSTs a GraphQL operation for the server render; null data on errors. */
async function graphql<T>(
  operationName: string,
  query: string,
  variables: Record<string, unknown>,
  what: string,
): Promise<{ data: T | null; userError: string | null }> {
  let res: Response;
  try {
    res = await fetch(`${SERVER_API_BASE_URL}/graphql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operationName, query, variables }),
      cache: 'no-store',
    });
  } catch (error) {
    throw new ApiUnavailableError(what, error);
  }
  const result = (await res.json().catch(() => ({}))) as {
    data?: T | null;
    errors?: { message: string; extensions?: { code?: string } }[];
  };
  const userError = result.errors?.find(
    (e) => e.extensions?.code === 'BAD_USER_INPUT',
  );
  if (userError) return { data: null, userError: userError.message };
  if (!result.data || result.errors) {
    throw new ApiUnavailableError(what, result.errors ?? res.status);
  }
  return { data: result.data, userError: null };
}

export type BookFilter = {
  query?: string;
  authorId?: number;
  releasedFrom?: number;
  releasedTo?: number;
};

export type SearchResult = {
  books: BookCard[];
  totalCount: number;
  endCursor: string | null;
  hasNextPage: boolean;
};

const SEARCH_QUERY = `query Search($filter: BookFilter, $first: Int!, $after: String) {
  books(filter: $filter, first: $first, after: $after) {
    totalCount
    pageInfo { hasNextPage endCursor }
    edges { node { id title releaseDate author { id firstName lastName } } }
  }
}`;

const SHELF_QUERY = `query Shelf($first: Int!, $after: String) {
  books(first: $first, after: $after) {
    totalCount
    pageInfo { hasNextPage endCursor }
    edges { node { id title pageCount author { id firstName lastName } } }
  }
}`;

export type Shelf = {
  books: (Omit<BookCard, 'releaseDate'> & { pageCount: number })[];
  totalCount: number;
  /** Where the next bookcase starts, or null at the end. */
  next: string | null;
};

/** One bookcase of the catalogue, starting after a cursor. */
export async function getShelf(after?: string): Promise<Shelf> {
  const { data } = await graphql<{
    books: {
      totalCount: number;
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
      edges: { node: Shelf['books'][number] }[];
    };
  }>(
    'Shelf',
    SHELF_QUERY,
    { first: CASE_SIZE, after: after ?? null },
    'the shelves',
  );
  if (!data) throw new ApiUnavailableError('the shelves');
  const { edges, pageInfo, totalCount } = data.books;
  return {
    books: edges.map(({ node }) => node),
    totalCount,
    next: pageInfo.hasNextPage ? pageInfo.endCursor : null,
  };
}

/** Books matching `filter`, 20 at a time; `userError` for a bad filter. */
export async function searchBooks(
  filter: BookFilter,
  after?: string,
): Promise<{ result: SearchResult | null; userError: string | null }> {
  const { data, userError } = await graphql<{
    books: {
      totalCount: number;
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
      edges: { node: BookCard }[];
    };
  }>(
    'Search',
    SEARCH_QUERY,
    { filter, first: 20, after: after ?? null },
    'the search results',
  );
  if (!data) return { result: null, userError };
  return {
    userError: null,
    result: {
      books: data.books.edges.map(({ node }) => node),
      totalCount: data.books.totalCount,
      endCursor: data.books.pageInfo.endCursor,
      hasNextPage: data.books.pageInfo.hasNextPage,
    },
  };
}

export type AuthorOption = { id: number; firstName: string; lastName: string };

const AUTHOR_OPTIONS_QUERY = `query AuthorOptions {
  authors(first: 100) { edges { node { id firstName lastName } } }
}`;

/** Up to 100 authors, for the search form's author filter. */
export async function getAuthorOptions(): Promise<AuthorOption[]> {
  const { data } = await graphql<{
    authors: { edges: { node: AuthorOption }[] };
  }>('AuthorOptions', AUTHOR_OPTIONS_QUERY, {}, 'the authors');
  return (data?.authors.edges ?? []).map(({ node }) => node);
}

export type AuthorProfile = AuthorOption & {
  books: { id: number; title: string; releaseDate: string }[];
  /** All of the author's books, which may be more than `books` holds. */
  bookCount: number;
};

/** The most books an author profile lists (the API's largest page). */
export const AUTHOR_PROFILE_BOOKS = 100;

const AUTHOR_PROFILE_QUERY = `query AuthorProfile($id: Int!, $first: Int!) {
  author(id: $id) {
    id firstName lastName
    books(first: $first) { totalCount edges { node { id title releaseDate } } }
  }
}`;

type AuthorProfileData = {
  author:
    | (AuthorOption & {
        books: {
          totalCount: number;
          edges: { node: AuthorProfile['books'][number] }[];
        };
      })
    | null;
};

/** An author with their books, or null when there is no such author. */
export const getAuthorProfile = cache(
  async (id: string): Promise<AuthorProfile | null> => {
    if (!/^[1-9]\d{0,9}$/.test(id)) return null;
    const { data } = await graphql<AuthorProfileData>(
      'AuthorProfile',
      AUTHOR_PROFILE_QUERY,
      { id: Number(id), first: AUTHOR_PROFILE_BOOKS },
      'this author',
    );
    const author = data?.author;
    if (!author) return null;
    return {
      id: author.id,
      firstName: author.firstName,
      lastName: author.lastName,
      books: author.books.edges.map(({ node }) => node),
      bookCount: author.books.totalCount,
    };
  },
);
