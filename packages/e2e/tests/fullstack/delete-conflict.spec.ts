import { expect, test } from '@playwright/test';
import {
  createAuthor,
  createBook,
  getJson,
  resetData,
  signInAsEditor,
} from './api';

test.beforeEach(async ({ request, context }) => {
  await resetData(request);
  // The forms are for editors: sign the browser in as one.
  await signInAsEditor(context);
});

test('deleting an author with books is refused with an explanation', async ({
  page,
  request,
}) => {
  const author = await createAuthor(request, 'Lena', 'Voss');
  await createBook(request, {
    title: 'A Map of Small Kindnesses',
    authorId: author.id,
    pageCount: 204,
    releaseDate: '2021-03-02',
  });

  await page.goto(`/author/${author.id}/delete`);
  await page.getByRole('button', { name: 'Yes, Delete' }).click();

  // Next.js also renders an (empty) route announcer with role="alert".
  await expect(
    page.getByRole('alert').filter({ hasText: 'still has books' })
  ).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/author/${author.id}/delete$`));
  expect((await getJson(request, `/author/${author.id}`)).status).toBe(200);
});
