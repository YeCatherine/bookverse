import { expect, test } from '@playwright/test';
import { expectAccessible } from './accessible';
import { createAuthor, createBook, resetData } from './api';
import { chapterBody, createChapter } from './readers';

/**
 * A signed-out visit is the most common one: it must not log errors or
 * failed requests in the reader's console (Lighthouse "errors in console"
 * fails best practices for every page otherwise).
 */
test('signed-out pages load without console errors or failed requests', async ({
  page,
  request,
}) => {
  await resetData(request);
  const author = await createAuthor(request, 'Ada', 'Quill');
  const book = await createBook(request, {
    title: 'Salt Roads',
    authorId: author.id,
    pageCount: 120,
    releaseDate: '2020-05-01',
  });

  const problems: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push(`console: ${msg.text()}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) problems.push(`${res.status()} ${res.url()}`);
  });

  for (const path of ['/', `/book/${book.id}`, '/search?q=salt', '/signin']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Sign in', exact: true })
    ).toBeVisible();
  }
  expect(problems).toEqual([]);
});

test('a book with chapters keeps its heading order', async ({
  page,
  request,
}) => {
  await resetData(request);
  const author = await createAuthor(request, 'Ada', 'Quill');
  const book = await createBook(request, {
    title: 'Salt Roads',
    authorId: author.id,
    pageCount: 120,
    releaseDate: '2020-05-01',
  });
  await createChapter(request, {
    bookId: book.id,
    position: 1,
    title: 'Harbour',
    body: chapterBody(1),
  });
  await page.goto(`/book/${book.id}`);
  await expect(
    page.getByRole('heading', { level: 2, name: 'Chapters' })
  ).toBeVisible();
  await expectAccessible(page);
});
