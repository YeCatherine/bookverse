import { expect, test } from '@playwright/test';
import { API_BASE_URL } from '../../env';
import { mockApi } from './api-mock';

test('the book page lists its chapters in reading order', async ({ page }) => {
  await mockApi(page);
  await page.goto('/book/1');

  const list = page
    .getByRole('region', { name: 'Chapters' })
    .getByRole('listitem');
  await expect(list).toHaveText([
    'Arrival',
    'The Pear Ledger',
    'Frost Before Morning',
  ]);
});

test('a chapter can be read and paged through', async ({ page }) => {
  await mockApi(page);
  await page.goto('/book/1');

  await page.getByRole('link', { name: 'The Pear Ledger' }).click();
  await expect(page).toHaveURL(/\/book\/1\/chapter\/2$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Chapter 2: The Pear Ledger'
  );
  // Blank lines in the text become separate paragraphs.
  await expect(page.locator('article p')).toHaveText([
    'Each page was a year.',
    'Each line was a tree.',
  ]);

  const nav = page.getByRole('navigation', { name: 'Chapters' });
  await nav.getByRole('link', { name: 'Next: Frost Before Morning' }).click();
  await expect(page).toHaveURL(/\/chapter\/3$/);
  await expect(nav.getByRole('link', { name: /^Next:/ })).toHaveCount(0);

  await nav.getByRole('link', { name: 'Previous: The Pear Ledger' }).click();
  await nav.getByRole('link', { name: 'Previous: Arrival' }).click();
  await expect(page).toHaveURL(/\/chapter\/1$/);
  await expect(nav.getByRole('link', { name: /^Previous:/ })).toHaveCount(0);

  await page.getByRole('link', { name: 'Back to the book' }).click();
  await expect(page).toHaveURL(/\/book\/1$/);
});

test('a missing chapter says so', async ({ page }) => {
  await mockApi(page);
  await page.goto('/book/1/chapter/9');
  await expect(
    page.getByRole('alert').filter({ hasText: 'Chapter not found.' })
  ).toBeVisible();
});

test('a book without chapters says so', async ({ page }) => {
  await mockApi(page);
  await page.route(`${API_BASE_URL}/book/1/chapters`, (route) =>
    route.fulfill({ json: [] })
  );
  await page.goto('/book/1');
  await expect(page.getByText('No chapters yet.')).toBeVisible();
});
