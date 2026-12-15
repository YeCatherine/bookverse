import { expect, test } from '@playwright/test';
import { mockApi } from './api-mock';

test('author detail shows a readable heading and labels', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await mockApi(page);

  await page.goto('/author/1');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Author');
  await expect(page.getByText('First Name : Elise')).toBeVisible();
  await expect(page.getByText('Last Name : Rowan')).toBeVisible();
  await expect(page.getByText('$author')).toHaveCount(0);
  expect(errors).toEqual([]);
});
