import { expect, test } from '@playwright/test';
import { createAuthor, createBook, resetData } from './api';

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

test('search, author profile and no-results recovery against the real API', async ({
  page,
  request,
}) => {
  const ellery = await createAuthor(request, 'Marin', 'Ellery');
  const brandt = await createAuthor(request, 'Zoë', 'Brandt');
  for (const [title, authorId, releaseDate] of [
    ['The Cedar Letters', ellery.id, '2022-09-06'],
    ['Harbour Lights', ellery.id, '2019-03-03'],
    ['Winter Letters', brandt.id, '2021-01-15'],
  ] as const) {
    await createBook(request, { title, authorId, pageCount: 200, releaseDate });
  }

  // Accent-insensitive author match through GraphQL, in the server HTML.
  const html = await (await request.get('/search?q=zoe')).text();
  expect(html).toContain('1 book found');
  expect(html).toContain('Winter Letters');

  await page.goto('/');
  await page
    .getByRole('search', { name: 'Books' })
    .getByLabel('Title or author')
    .fill('letters');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: '2 books found' })
  ).toBeVisible();

  await page.getByLabel('Author', { exact: true }).selectOption({
    label: 'Marin Ellery',
  });
  await page.getByLabel('Released up to').fill('2020');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'No books match this search' })
  ).toBeVisible();

  // Recovery: dropping the year finds Ellery's letters.
  await page.getByRole('link', { name: 'Search any release year' }).click();
  const results = page.getByRole('list', { name: 'Search results' });
  await expect(
    results.getByRole('link', { name: 'The Cedar Letters' })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: '1 book found' })
  ).toBeVisible();

  // The author link leads to the server-rendered profile, newest first.
  await results.getByRole('link', { name: 'Marin Ellery' }).click();
  await expect(page).toHaveURL(new RegExp(`/author/${ellery.id}$`));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Marin Ellery'
  );
  await expect(
    page
      .getByRole('region', { name: 'Books by Marin Ellery' })
      .getByRole('link')
  ).toHaveText(['The Cedar Letters', 'Harbour Lights']);
});
