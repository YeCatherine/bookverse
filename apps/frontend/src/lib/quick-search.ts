import { API_BASE_URL } from '@/lib/api';
import type { BookCard } from '@/lib/server-api';

const QUICK_SEARCH = `query QuickSearch($filter: BookFilter, $first: Int!) {
  books(filter: $filter, first: $first) {
    edges { node { id title releaseDate author { id firstName lastName } } }
  }
}`;

/** Up to six books matching `query`, from the browser (search palette). */
export async function quickSearch(
  query: string,
  signal?: AbortSignal,
): Promise<BookCard[]> {
  const res = await fetch(`${API_BASE_URL}/graphql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      operationName: 'QuickSearch',
      query: QUICK_SEARCH,
      variables: { filter: { query }, first: 6 },
    }),
    signal,
  });
  const body = (await res.json()) as {
    data?: { books: { edges: { node: BookCard }[] } } | null;
    errors?: unknown[];
  };
  if (!res.ok || !body.data || body.errors) throw new Error('search failed');
  return body.data.books.edges.map(({ node }) => node);
}
