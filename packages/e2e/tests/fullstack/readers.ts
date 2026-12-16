import { APIRequestContext, Browser, expect, Page } from '@playwright/test';
import { API_BASE_URL, FIXTURE_CONTROL_URL } from '../../env';

/** Synthetic readers in their own browser contexts (devices). */
export const PASSWORD = 'a long synthetic passphrase';

export const uniqueEmail = (name: string) =>
  `${name}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}@example.test`;

export async function signUp(
  browser: Browser,
  name: string
): Promise<{ page: Page; email: string }> {
  const email = uniqueEmail(name.toLowerCase());
  const page = await (await browser.newContext()).newPage();
  await page.goto('/signup');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Display name').fill(name);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/library$/);
  return { page, email };
}

/** The same reader on another device: a fresh context, signed in. */
export async function signInElsewhere(
  browser: Browser,
  email: string
): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/signin');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/library$/);
  return page;
}

/** Adds a chapter through the fixture server's test-only control port. */
export async function createChapter(
  request: APIRequestContext,
  chapter: { bookId: number; position: number; title: string; body: string }
) {
  const res = await request.post(`${FIXTURE_CONTROL_URL}/chapters`, {
    data: chapter,
  });
  expect(res.status(), await res.text()).toBe(201);
}

/** Thirty synthetic paragraphs, each several lines long. */
export const chapterBody = (chapter: number) =>
  Array.from(
    { length: 30 },
    (_, i) =>
      `Chapter ${chapter}, paragraph ${i + 1}. ` +
      'The orchard kept its own calendar, and the ledger kept the orchard. '.repeat(
        6
      )
  ).join('\n\n');

export type Place = { chapter: number; paragraph: number; offset: number };

/** The place the API holds for this reader (cookies of `page`). */
export async function savedPlace(
  page: Page,
  bookId: number
): Promise<Place | null> {
  const res = await page
    .context()
    .request.get(`${API_BASE_URL}/reading/books/${bookId}/progress`);
  expect(res.ok()).toBeTruthy();
  const { progress } = await res.json();
  return progress
    ? {
        chapter: progress.chapter,
        paragraph: progress.paragraph,
        offset: progress.offset,
      }
    : null;
}

/**
 * Scrolls so paragraph `n` (1-based) crosses the line under the toolbar,
 * `fraction` of the way through it. The toolbar only sticks once the page
 * has scrolled past the site header, so this measures again until it holds.
 */
export async function scrollToParagraph(page: Page, n: number, fraction = 0.3) {
  await page.evaluate(
    ([n, fraction]) => {
      for (let i = 0; i < 4; i++) {
        const bar = document
          .querySelector('[data-testid="reader"] > div')!
          .getBoundingClientRect().bottom;
        const box = document.getElementById(`p${n}`)!.getBoundingClientRect();
        const delta = box.top + fraction * box.height - bar;
        if (Math.abs(delta) < 1) return;
        window.scrollBy({ top: delta, behavior: 'instant' });
      }
    },
    [n, fraction] as const
  );
}

/**
 * Where paragraph `n` sits relative to the toolbar's bottom edge; NaN
 * while the chapter is still loading, so `expect.poll` keeps waiting.
 */
export async function paragraphOffset(page: Page, n: number) {
  return page.evaluate((n) => {
    const bar = document.querySelector('[data-testid="reader"] > div');
    const paragraph = document.getElementById(`p${n}`);
    if (!bar || !paragraph) return NaN;
    const box = paragraph.getBoundingClientRect();
    return (bar.getBoundingClientRect().bottom - box.top) / box.height;
  }, n);
}

export const isProgressSave = (url: string, method: string) =>
  method === 'PUT' && /\/reading\/books\/\d+\/progress$/.test(url);

/** Selects characters [start, end) of paragraph `n` (1-based), marks or not. */
export async function selectInParagraph(
  page: Page,
  n: number,
  start: number,
  end: number
) {
  await page.evaluate(
    ([n, start, end]) => {
      const paragraph = document.getElementById(`p${n}`)!;
      const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let seen = 0;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const length = node.textContent!.length;
        if (start >= seen && start <= seen + length) {
          range.setStart(node, start - seen);
        }
        if (end >= seen && end <= seen + length) {
          range.setEnd(node, end - seen);
          break;
        }
        seen += length;
      }
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
    },
    [n, start, end] as const
  );
}

export type SavedAnnotation = {
  id: number;
  paragraph: number;
  quote: string;
  note: string | null;
  version: number;
};

/** The reader's highlights in a book, as the API stores them. */
export async function savedAnnotations(
  page: Page,
  bookId: number
): Promise<SavedAnnotation[]> {
  const res = await page
    .context()
    .request.get(`${API_BASE_URL}/reading/books/${bookId}/annotations`);
  expect(res.ok()).toBeTruthy();
  return res.json();
}
