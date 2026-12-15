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
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Book');
  await expect(page.getByText('The Quiet Grove')).toBeVisible();
  expect(errors).toEqual([]);
});
