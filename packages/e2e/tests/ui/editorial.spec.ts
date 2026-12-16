import { expect, test } from '@playwright/test';
import { mockApi } from './api-mock';

test('a signed-out visitor is asked to sign in as an editor instead of seeing the form', async ({
  page,
}) => {
  await mockApi(page);
  await page.goto('/book/create');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Catalog editing' })
  ).toBeVisible();
  await expect(
    page.getByRole('link', {
      name: 'Sign in as an editor to change the catalog',
    })
  ).toBeVisible();
  await expect(page.getByLabel('Title:')).toHaveCount(0);
});

test('a reader is told only editors change the catalog', async ({ page }) => {
  await mockApi(page, { signedInAs: 'reader' });
  await page.goto('/author/1/delete');
  await expect(
    page.getByText('Only editors can add, change or delete books and authors.')
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /delete/i })).toHaveCount(0);
});

test('an editor sees a draft preview that follows the form and saves with the session and CSRF header', async ({
  page,
}) => {
  const requests = await mockApi(page, { signedInAs: 'editor' });
  await page.goto('/book/create');
  const preview = page.getByTestId('book-preview');
  await expect(preview).toContainText('Untitled');
  await page.getByLabel('Title:').fill('The Glass Orchard');
  await page.getByLabel('Author:').selectOption({ index: 1 });
  await page.getByLabel('Page Count:').fill('312');
  await page.getByLabel('Release Date:').fill('2021-04-09');
  await expect(preview).toContainText('The Glass Orchard');
  await expect(preview).toContainText(/^.*by \S+ \S+/);
  await expect(preview).toContainText('Released 2021 · 312 pages');
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page).toHaveURL(/\/book$/);
  const post = requests.find(
    (r) => r.method() === 'POST' && new URL(r.url()).pathname === '/book'
  );
  expect(post?.headers()['x-bookverse-csrf']).toBe('1');
});
