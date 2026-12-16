import type { AuthorOption, BookFilter } from '@/lib/server-api';

/** The search form's fields, as they appear in the address. */
export type SearchParams = {
  q?: string;
  author?: string;
  from?: string;
  to?: string;
  after?: string;
};

export type ParsedSearch = {
  filter: BookFilter;
  /** Problems with the address, shown instead of searching. */
  errors: string[];
  after?: string;
};

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim() || undefined;

const YEAR = /^\d{1,4}$/;

/** Reads and checks the search filters from the address. */
export function parseSearch(
  raw: Record<string, string | string[] | undefined>,
): ParsedSearch {
  const errors: string[] = [];
  const filter: BookFilter = {};
  const q = first(raw.q);
  if (q) filter.query = q.slice(0, 100);
  const author = first(raw.author);
  if (author) {
    if (/^[1-9]\d{0,9}$/.test(author)) filter.authorId = Number(author);
    else errors.push('Choose an author from the list.');
  }
  for (const [key, field, label] of [
    ['from', 'releasedFrom', 'Released from'],
    ['to', 'releasedTo', 'Released up to'],
  ] as const) {
    const value = first(raw[key]);
    if (!value) continue;
    if (YEAR.test(value) && Number(value) >= 1) filter[field] = Number(value);
    else errors.push(`${label} must be a year, such as 2021.`);
  }
  if (
    filter.releasedFrom !== undefined &&
    filter.releasedTo !== undefined &&
    filter.releasedFrom > filter.releasedTo
  ) {
    errors.push('The first year must not be after the last year.');
  }
  return { filter, errors, after: first(raw.after) };
}

/** The /search address for `filter` (empty fields left out). */
export function searchHref(filter: BookFilter, after?: string): string {
  const params = new URLSearchParams();
  if (filter.query) params.set('q', filter.query);
  if (filter.authorId) params.set('author', String(filter.authorId));
  if (filter.releasedFrom) params.set('from', String(filter.releasedFrom));
  if (filter.releasedTo) params.set('to', String(filter.releasedTo));
  if (after) params.set('after', after);
  const query = params.toString();
  return query ? `/search?${query}` : '/search';
}

export type Suggestion = { label: string; href: string };

/**
 * Ways out of an empty result, most specific first: drop one filter at a
 * time, search each word of a several-word query on its own, then clear
 * everything. Each one is a plain link, so it works before scripts load.
 */
export function recoverySuggestions(
  filter: BookFilter,
  authors: AuthorOption[],
): Suggestion[] {
  const suggestions: Suggestion[] = [];
  const author = authors.find((a) => a.id === filter.authorId);
  const authorLabel = author
    ? `${author.firstName} ${author.lastName}`
    : 'the chosen author';
  const without = (patch: Partial<Record<keyof BookFilter, undefined>>) =>
    searchHref({ ...filter, ...patch });

  if (
    filter.query &&
    (filter.authorId || filter.releasedFrom || filter.releasedTo)
  ) {
    suggestions.push({
      label: `Search “${filter.query}” in every book`,
      href: searchHref({ query: filter.query }),
    });
  }
  if (filter.authorId && filter.query) {
    suggestions.push({
      label: `All books by ${authorLabel}`,
      href: searchHref({ authorId: filter.authorId }),
    });
  }
  if (filter.authorId && (filter.releasedFrom || filter.releasedTo)) {
    suggestions.push({
      label: 'Search any author',
      href: without({ authorId: undefined }),
    });
  }
  if (
    (filter.releasedFrom || filter.releasedTo) &&
    (filter.query || filter.authorId)
  ) {
    suggestions.push({
      label: 'Search any release year',
      href: without({ releasedFrom: undefined, releasedTo: undefined }),
    });
  }
  const words = (filter.query ?? '').split(/\s+/).filter(Boolean);
  if (words.length > 1) {
    for (const word of words.slice(0, 3)) {
      suggestions.push({
        label: `Search for “${word}” only`,
        href: searchHref({ ...filter, query: word }),
      });
    }
  }
  suggestions.push({ label: 'Clear all filters', href: '/search' });
  // Two routes can lead to the same address; keep the first.
  return suggestions.filter(
    (s, i) => suggestions.findIndex((t) => t.href === s.href) === i,
  );
}
