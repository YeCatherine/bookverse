import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  parseSearch,
  recoverySuggestions,
  searchHref,
} from '../../../../apps/frontend/src/lib/search.ts';

const authors = [{ id: 2, firstName: 'Marin', lastName: 'Ellery' }];

test('parseSearch reads the filters and reports bad ones', () => {
  assert.deepEqual(
    parseSearch({ q: ' grove ', author: '2', from: '2019', to: '2021' }),
    {
      filter: {
        query: 'grove',
        authorId: 2,
        releasedFrom: 2019,
        releasedTo: 2021,
      },
      errors: [],
      after: undefined,
    }
  );
  assert.deepEqual(parseSearch({ from: '2022', to: '2020' }).errors, [
    'The first year must not be after the last year.',
  ]);
  assert.deepEqual(parseSearch({ author: 'x', from: '20th' }).errors, [
    'Choose an author from the list.',
    'Released from must be a year, such as 2021.',
  ]);
  assert.deepEqual(parseSearch({ q: ['a', 'b'], to: '0' }).errors, [
    'Released up to must be a year, such as 2021.',
  ]);
  assert.deepEqual(parseSearch({}).filter, {});
});

test('searchHref keeps only the fields that are set', () => {
  assert.equal(searchHref({}), '/search');
  assert.equal(
    searchHref({ query: 'a b', authorId: 2, releasedTo: 2020 }, 'cur'),
    '/search?q=a+b&author=2&to=2020&after=cur'
  );
});

test('recoverySuggestions relaxes one filter at a time, then clears all', () => {
  assert.deepEqual(
    recoverySuggestions(
      { query: 'cedar grove', authorId: 2, releasedFrom: 2020 },
      authors
    ),
    [
      {
        label: 'Search “cedar grove” in every book',
        href: '/search?q=cedar+grove',
      },
      { label: 'All books by Marin Ellery', href: '/search?author=2' },
      { label: 'Search any author', href: '/search?q=cedar+grove&from=2020' },
      {
        label: 'Search any release year',
        href: '/search?q=cedar+grove&author=2',
      },
      {
        label: 'Search for “cedar” only',
        href: '/search?q=cedar&author=2&from=2020',
      },
      {
        label: 'Search for “grove” only',
        href: '/search?q=grove&author=2&from=2020',
      },
      { label: 'Clear all filters', href: '/search' },
    ]
  );
});

test('a plain one-word search only offers to clear it', () => {
  assert.deepEqual(recoverySuggestions({ query: 'zzz' }, authors), [
    { label: 'Clear all filters', href: '/search' },
  ]);
});
