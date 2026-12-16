import { expect, Page, test } from '@playwright/test';
import { expectAccessible } from './accessible';
import { createAuthor, createBook, resetData } from './api';
import {
  chapterBody,
  createChapter,
  savedAnnotations,
  scrollToParagraph,
  selectInParagraph,
  signInElsewhere,
  signUp,
} from './readers';

/**
 * Highlights and notes against the real API. Two browser contexts are two
 * devices of one reader, editing the same note.
 */
let bookId: number;
const P2 = chapterBody(1).split('\n\n')[1];

test.beforeEach(async ({ request }) => {
  await resetData(request);
  const author = await createAuthor(request, 'Elise', 'Rowan');
  ({ id: bookId } = await createBook(request, {
    title: 'The Pear Ledger',
    authorId: author.id,
    pageCount: 212,
    releaseDate: '2023-04-18',
  }));
  await createChapter(request, {
    bookId,
    position: 1,
    title: 'Arrival',
    body: chapterBody(1),
  });
});

const openChapter = async (page: Page) => {
  await page.goto(`/book/${bookId}/chapter/1`);
  await expect(page.locator('#p30')).toBeAttached();
};

const panel = (page: Page) =>
  page.getByRole('region', { name: 'Highlights and notes' });

test('a highlight made from the keyboard is marked, listed and kept', async ({
  browser,
}) => {
  const { page } = await signUp(browser, 'Alice');
  await openChapter(page);
  await selectInParagraph(page, 2, 10, 40);
  const button = page.getByRole('button', { name: 'Highlight selection' });
  await button.focus();
  await page.keyboard.press('Enter');

  await expect(page.locator('#p2 mark')).toHaveText(P2.slice(10, 40));
  await expect(panel(page).getByRole('status')).toHaveText('Highlight saved.');
  await expect(panel(page).getByRole('listitem')).toHaveCount(1);
  expect(await savedAnnotations(page, bookId)).toMatchObject([
    { paragraph: 1, quote: P2.slice(10, 40), note: null },
  ]);
  await expectAccessible(page);

  await page.reload();
  await expect(page.locator('#p2 mark')).toHaveText(P2.slice(10, 40));

  // "Go to" opens its paragraph; "Delete" removes it everywhere.
  await panel(page)
    .getByRole('button', { name: /^Go to “/ })
    .click();
  await expect(page).toHaveURL(/\?p=1&o=0$/);
  await panel(page)
    .getByRole('button', { name: /^Delete “/ })
    .click();
  await expect(page.locator('#p2 mark')).toHaveCount(0);
  await expect(panel(page).getByRole('status')).toHaveText(
    'Highlight deleted.'
  );
  expect(await savedAnnotations(page, bookId)).toEqual([]);
});

test('a save that seemed to fail is retried without a duplicate', async ({
  browser,
}) => {
  const { page } = await signUp(browser, 'Alice');
  await openChapter(page);
  // The first create reaches the API, but its answer is lost.
  let lost = false;
  await page.route(/\/reading\/books\/\d+\/annotations$/, async (route) => {
    if (route.request().method() !== 'POST' || lost) return route.fallback();
    lost = true;
    await route.fetch();
    await route.abort('failed');
  });

  await selectInParagraph(page, 2, 0, 25);
  await page.getByRole('button', { name: 'Highlight selection' }).click();
  const item = panel(page).getByRole('listitem');
  await expect(item.getByText('Not saved.')).toBeVisible();
  // Shown as the reader made it, even before it is saved.
  await expect(page.locator('#p2 mark')).toHaveText(P2.slice(0, 25));

  await item.getByRole('button', { name: /^Retry saving/ }).click();
  await expect(panel(page).getByRole('status')).toHaveText('Highlight saved.');
  await expect(item.getByText('Not saved.')).toHaveCount(0);
  expect(await savedAnnotations(page, bookId)).toHaveLength(1);
});

test('a note changed on two devices asks which to keep', async ({
  browser,
}) => {
  const { page: phone, email } = await signUp(browser, 'Alice');
  await openChapter(phone);
  await scrollToParagraph(phone, 3);
  await phone.getByRole('button', { name: 'Note on this paragraph' }).click();
  const field = panel(phone).getByLabel('Note on paragraph 3');
  await expect(field).toBeFocused();
  await field.fill('First thought');
  await panel(phone).getByRole('button', { name: 'Save note' }).click();
  await expect(panel(phone).getByText('First thought')).toBeVisible();

  const laptop = await signInElsewhere(browser, email);
  await openChapter(laptop);
  await expect(panel(laptop).getByText('First thought')).toBeVisible();

  // The phone edits first; the laptop's edit started from the old note.
  const edit = async (page: Page, note: string) => {
    await panel(page)
      .getByRole('button', { name: /^Edit note on/ })
      .click();
    await panel(page)
      .getByLabel(/^Note on “/)
      .fill(note);
    await panel(page).getByRole('button', { name: 'Save note' }).click();
  };
  await edit(phone, 'Phone revision');
  await expect(panel(phone).getByRole('status')).toHaveText('Note saved.');
  await edit(laptop, 'Laptop revision');

  const conflict = panel(laptop).getByRole('group', { name: 'Note conflict' });
  await expect(conflict).toContainText('Theirs: “Phone revision”');
  await expect(conflict).toContainText('Yours: “Laptop revision”');
  await expectAccessible(laptop);
  await conflict.getByRole('button', { name: 'Keep mine' }).click();
  await expect(conflict).toHaveCount(0);
  await expect(panel(laptop).getByText('Laptop revision')).toBeVisible();
  expect(await savedAnnotations(laptop, bookId)).toMatchObject([
    { note: 'Laptop revision', version: 3 },
  ]);

  // Now the phone is behind: keeping theirs takes the laptop's note.
  await edit(phone, 'Phone again');
  const phoneConflict = panel(phone).getByRole('group', {
    name: 'Note conflict',
  });
  await phoneConflict.getByRole('button', { name: 'Keep theirs' }).click();
  await expect(panel(phone).getByText('Laptop revision')).toBeVisible();
  expect(await savedAnnotations(phone, bookId)).toMatchObject([
    { note: 'Laptop revision', version: 3 },
  ]);
});
