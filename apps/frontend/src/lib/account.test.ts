import { describe, expect, it } from 'vitest';
import { safeNextPath } from './account';

describe('where to go after signing in', () => {
  it.each([
    '/library',
    '/book/3',
    '/search?q=a%2Fb&from=1990#results',
    '/signin?next=%2Flibrary',
  ])('keeps the path on this site %j', (next) => {
    expect(safeNextPath(next)).toBe(next);
  });

  // The URL parser drops tabs and newlines, reads "\" as "/" and resolves
  // "/." segments, so each of these would leave the site.
  it.each([
    '//evil.example/x',
    '/\\evil.example/x',
    '/\t/evil.example/x',
    '/\n/evil.example/x',
    '/\r\\evil.example/x',
    '/.//evil.example/x',
    '/a/..//evil.example/x',
    'https://evil.example/x',
    'javascript:alert(1)',
    'library',
    '',
    null,
    undefined,
  ])('goes to the library instead of %j', (next) => {
    expect(safeNextPath(next)).toBe('/library');
  });
});
