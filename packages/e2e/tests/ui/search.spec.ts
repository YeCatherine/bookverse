import { expect, test } from '@playwright/test';
import { mockApi } from './api-mock';

test('search runs from the address, so results can be shared', async ({
  page,
  request,
}) => {
  // Server-rendered: the results are in the HTML.
  const html = await (await request.get('/search?q=letters')).text();
  expect(html).toContain('1 book found');
  expect(html).toMatch(/<a[^>]+href="\/book\/2"[^>]*>The Cedar Letters<\/a>/);

  await mockApi(page);
  await page.goto('/');
  await page
    .getByRole('search', { name: 'Books' })
    .getByLabel('Title or author')
    .fill('ellery');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page).toHaveURL(/\/search\?q=ellery$/);
  const results = page.getByRole('list', { name: 'Search results' });
  await expect(
    results.getByRole('link', { name: /Letters|Lights/ })
  ).toHaveText(['The Cedar Letters', 'Harbour Lights']);

  // Narrowing by year keeps the words and the address in step.
  await page.getByLabel('Released from').fill('2020');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page).toHaveURL(/\/search\?q=ellery&author=&from=2020&to=$/);
  await expect(
    page.getByRole('heading', { name: '1 book found' })
  ).toBeVisible();
  await expect(page.getByLabel('Title or author')).toHaveValue('ellery');
});

test('no results offers ways to broaden the search and books to start with', async ({
  page,
}) => {
  await mockApi(page);
  await page.goto('/search?q=cedar+grove&author=1&from=2023');
  await expect(
    page.getByRole('heading', { name: 'No books match this search' })
  ).toBeVisible();
  const region = page.getByRole('region', {
    name: 'No books match this search',
  });
  await expect(region.getByRole('list').first().getByRole('link')).toHaveText([
    'Search “cedar grove” in every book',
    'All books by Elise Rowan',
    'Search any author',
    'Search any release year',
    'Search for “cedar” only',
    'Search for “grove” only',
    'Clear all filters',
  ]);
  await expect(
    page.getByRole('list', { name: 'Suggested books' }).getByRole('link', {
      name: 'The Quiet Grove',
    })
  ).toBeVisible();

  // One step out of the dead end finds something.
  await page.getByRole('link', { name: 'Search for “cedar” only' }).click();
  await expect(page).toHaveURL(/\/search\?q=cedar&author=1&from=2023$/);
  await expect(
    page.getByRole('heading', { name: 'No books match this search' })
  ).toBeVisible();
  await page
    .getByRole('link', { name: 'Search “cedar” in every book' })
    .click();
  await expect(
    page.getByRole('heading', { name: '1 book found' })
  ).toBeVisible();
});

test('impossible filters are explained instead of searched', async ({
  page,
}) => {
  await mockApi(page);
  await page.goto('/search?from=2022&to=2020&author=x');
  const alert = page.getByRole('alert').filter({ hasText: 'Check the search' });
  await expect(alert).toContainText(
    'The first year must not be after the last year.'
  );
  await expect(alert).toContainText('Choose an author from the list.');
});
