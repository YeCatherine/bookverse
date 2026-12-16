import { expect, test } from '@playwright/test';
import { mockApi } from './api-mock';

test('book detail renders the book instead of a server error', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await mockApi(page);

  const response = await page.goto('/book/1');

  expect(response?.status()).toBe(200);
  // The book's title is the page's only top-level heading.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'The Quiet Grove'
  );
  await expect(page.getByRole('link', { name: 'Elise Rowan' })).toHaveAttribute(
    'href',
    '/author/1'
  );
  expect(errors).toEqual([]);
});
