import { expect, test } from '@playwright/test';
import { createAuthor, createBook, resetData } from './api';

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

test('the book page shows the generated cover', async ({ page, request }) => {
  const author = await createAuthor(request, 'Lena', 'Voss');
  const book = await createBook(request, {
    title: 'A Map of Small Kindnesses',
    authorId: author.id,
    pageCount: 204,
    releaseDate: '2021-03-02',
  });

  await page.goto(`/book/${book.id}`);
  const cover = page.getByRole('img', {
    name: 'Cover of A Map of Small Kindnesses',
  });
  await expect(cover).toBeVisible();
  // naturalWidth is 0 when the image failed to load or decode.
  await expect
    .poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(400);
});
