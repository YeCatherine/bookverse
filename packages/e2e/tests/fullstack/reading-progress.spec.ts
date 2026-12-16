import { expect, test } from '@playwright/test';
import { expectAccessible } from './accessible';
import { createAuthor, createBook, resetData } from './api';
import {
  chapterBody,
  createChapter,
  isProgressSave,
  paragraphOffset,
  savedPlace,
  scrollToParagraph,
  signInElsewhere,
  signUp,
} from './readers';

/**
 * A signed-in reader's place, saved as they read, against the real API.
 * Two browser contexts stand for two devices of the same reader.
 */
let bookId: number;

test.beforeEach(async ({ request }) => {
  await resetData(request);
  const author = await createAuthor(request, 'Elise', 'Rowan');
  ({ id: bookId } = await createBook(request, {
    title: 'The Pear Ledger',
    authorId: author.id,
    pageCount: 212,
    releaseDate: '2023-04-18',
  }));
  for (const position of [1, 2]) {
    await createChapter(request, {
      bookId,
      position,
      title: position === 1 ? 'Arrival' : 'The Ledger',
      body: chapterBody(position),
    });
  }
});

test('the place is saved while reading, at most every 2 s, and on leaving', async ({
  browser,
}) => {
  const { page } = await signUp(browser, 'Alice');
  const saves: number[] = [];
  page.on('request', (r) => {
    if (isProgressSave(r.url(), r.method())) saves.push(Date.now());
  });

  await page.goto(`/book/${bookId}/chapter/1`);
  await expect(page.locator('#p30')).toBeAttached();
  // The first place is saved at once.
  const first = page.waitForResponse((r) =>
    isProgressSave(r.url(), r.request().method())
  );
  await scrollToParagraph(page, 5);
  expect((await (await first).json()).moved).toBe(true);
  expect(await savedPlace(page, bookId)).toMatchObject({
    chapter: 1,
    paragraph: 4,
  });

  // Reading on quickly: no save inside the 2 s window, then one with the
  // last place.
  const before = saves.length;
  const started = Date.now();
  for (let n = 6; n <= 15; n++) {
    await scrollToParagraph(page, n);
    await page.waitForTimeout(100);
  }
  expect(saves.slice(before).filter((t) => t - started < 1500).length).toBe(0);
  await expect
    .poll(() => savedPlace(page, bookId), { timeout: 5000 })
    .toMatchObject({ chapter: 1, paragraph: 14 });
  expect(saves.length - before).toBe(1);

  // Leaving before the next save is due still saves (pagehide/keepalive).
  await scrollToParagraph(page, 20);
  await page.goto(`/book/${bookId}`);
  await expect
    .poll(() => savedPlace(page, bookId), { timeout: 5000 })
    .toMatchObject({ chapter: 1, paragraph: 19 });

  // The book page leads straight back to that place.
  const resume = page.getByRole('link', {
    name: 'Continue reading: chapter 1',
  });
  await expect(resume).toHaveAttribute(
    'href',
    new RegExp(`/book/${bookId}/chapter/1\\?p=19&o=\\d+$`)
  );
  await resume.click();
  await expect(page.locator('#p20')).toBeVisible();
  await expect
    .poll(() => paragraphOffset(page, 20))
    .toBeGreaterThanOrEqual(0.2);
  expect(await paragraphOffset(page, 20)).toBeLessThanOrEqual(0.4);
});

test('a device behind the furthest place offers to go there or to stay', async ({
  browser,
}) => {
  const { page: phone, email } = await signUp(browser, 'Alice');
  await phone.goto(`/book/${bookId}/chapter/2`);
  await expect(phone.locator('#p30')).toBeAttached();
  await scrollToParagraph(phone, 10);
  await expect
    .poll(() => savedPlace(phone, bookId))
    .toMatchObject({ chapter: 2, paragraph: 9 });

  // The laptop opens chapter 1: reading there does not undo the phone.
  const laptop = await signInElsewhere(browser, email);
  await laptop.goto(`/book/${bookId}/chapter/1`);
  await expect(laptop.locator('#p30')).toBeAttached();
  await scrollToParagraph(laptop, 3);
  const notice = laptop.getByRole('region', { name: 'Your reading place' });
  await expect(notice.getByRole('status')).toHaveText(
    'You’ve read further: chapter 2, paragraph 10.'
  );
  expect(await savedPlace(laptop, bookId)).toMatchObject({
    chapter: 2,
    paragraph: 9,
  });
  await expectAccessible(laptop);

  // "Go there" opens the furthest place, and the notice goes.
  await notice.getByRole('button', { name: 'Go there' }).click();
  await expect(laptop).toHaveURL(
    new RegExp(`/book/${bookId}/chapter/2\\?p=9&o=\\d+$`)
  );
  await expect
    .poll(() => paragraphOffset(laptop, 10))
    .toBeGreaterThanOrEqual(0.2);
  await expect(notice).toHaveCount(0);

  // Going back on purpose: "Make this my place" moves the place back.
  await scrollToParagraph(laptop, 4);
  await expect(notice).toBeVisible();
  const back = laptop.waitForRequest(
    (r) =>
      isProgressSave(r.url(), r.method()) && r.postDataJSON()?.backward === true
  );
  await notice.getByRole('button', { name: 'Make this my place' }).click();
  await back;
  await expect(notice).toHaveCount(0);
  await expect
    .poll(() => savedPlace(laptop, bookId))
    .toMatchObject({ chapter: 2, paragraph: 3 });

  // The phone's book page now resumes there.
  await phone.goto(`/book/${bookId}`);
  await expect(
    phone.getByRole('link', { name: 'Continue reading: chapter 2' })
  ).toHaveAttribute('href', new RegExp(`\\?p=3&o=\\d+$`));
});

test('a signed-out reader reads without saving anything', async ({ page }) => {
  const calls: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/reading/')) calls.push(r.url());
  });
  await page.goto(`/book/${bookId}/chapter/1`);
  await expect(page.locator('#p30')).toBeAttached();
  await scrollToParagraph(page, 8);
  await page.waitForTimeout(2500);
  await page.goto(`/book/${bookId}`);
  await expect(
    page.getByRole('heading', { level: 1, name: 'The Pear Ledger' })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: /Continue reading/ })
  ).toHaveCount(0);
  expect(calls).toEqual([]);
});
