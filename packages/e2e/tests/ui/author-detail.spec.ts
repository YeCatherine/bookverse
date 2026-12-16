import { expect, test } from '@playwright/test';
import { mockApi } from './api-mock';

test('an author profile is server-rendered with their books, newest first', async ({
  page,
  request,
}) => {
  const res = await request.get('/author/2');
  expect(res.status()).toBe(200);
  const html = await res.text();
  expect(html).toMatch(/<h1[^>]*>Marin Ellery<\/h1>/);
  expect(html).toContain(
    '<link rel="canonical" href="http://localhost:3030/author/2"/>'
  );
  expect(html).toContain('<meta property="og:type" content="profile"/>');
  expect(html).toContain('"@type":"Person","name":"Marin Ellery"');

  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await mockApi(page);
  await page.goto('/author/2');
  await expect(page.getByText('2 books', { exact: true })).toBeVisible();
  const books = page
    .getByRole('region', { name: 'Books by Marin Ellery' })
    .getByRole('link');
  await expect(books).toHaveText(['The Cedar Letters', 'Harbour Lights']);
  await page.getByRole('link', { name: 'Search Marin Ellery’s books' }).click();
  await expect(page).toHaveURL(/\/search\?author=2$/);
  await expect(page.getByLabel('Author', { exact: true })).toHaveValue('2');
  await expect(
    page.getByRole('heading', { name: '2 books found' })
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test('an unknown author answers 404', async ({ request }) => {
  for (const id of ['4242', 'abc']) {
    expect((await request.get(`/author/${id}`)).status(), id).toBe(404);
  }
});
