import { expect, test } from '@playwright/test';
import { createAuthor, getJson, resetData, signInAsEditor } from './api';

test.beforeEach(async ({ request, context }) => {
  await resetData(request);
  // The forms are for editors: sign the browser in as one.
  await signInAsEditor(context);
});

test('a book can be created for an author, viewed, edited and deleted', async ({
  page,
  request,
}) => {
  const author = await createAuthor(request, 'Marin', 'Ellery');
  const otherAuthor = await createAuthor(request, 'Lena', 'Voss');

  await page.goto('/book/create');
  await page.getByLabel('Title:').fill('The Cedar Letters');
  await page.getByLabel('Author:').selectOption({ label: 'Marin Ellery' });
  await page.getByLabel('Page Count:').fill('248');
  await page.getByLabel('Release Date:').fill('2022-09-06');
  await page.getByRole('button', { name: 'Submit' }).click();

  await expect(page).toHaveURL(/\/book$/);
  await page
    .getByRole('link', { name: 'The Cedar Letters', exact: true })
    .click();
  await expect(page).toHaveURL(/\/book\/\d+$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'The Cedar Letters'
  );
  const id = Number(new URL(page.url()).pathname.split('/').pop());

  const stored = await getJson<{
    pageCount: number;
    author: { id: number };
  }>(request, `/book/${id}`);
  expect(stored.body).toMatchObject({
    pageCount: 248,
    author: { id: author.id },
  });

  await page.goto(`/book/${id}/edit`);
  await expect(page.getByLabel('Author:')).toHaveValue(String(author.id));
  await expect(page.getByLabel('Release Date:')).toHaveValue('2022-09-06');
  await page.getByLabel('Page Count:').fill('256');
  // Changing the author through the real form must reach the database.
  await page.getByLabel('Author:').selectOption({ label: 'Lena Voss' });
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page).toHaveURL(/\/book$/);
  const edited = await getJson<{
    pageCount: number;
    author: { id: number };
  }>(request, `/book/${id}`);
  expect(edited.body).toMatchObject({
    pageCount: 256,
    author: { id: otherAuthor.id },
  });

  await page.goto('/book');
  await page.locator(`a[href="/book/${id}/delete"]`).click();
  await page.getByRole('button', { name: 'Yes, Delete' }).click();
  await expect(page).toHaveURL(/\/book$/);
  await expect(page.getByText('No content items available.')).toBeVisible();
  expect((await getJson(request, `/book/${id}`)).status).toBe(404);
  expect((await getJson(request, `/author/${author.id}`)).status).toBe(200);
});
