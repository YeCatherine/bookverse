import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { books, mockApi } from '../ui/api-mock';
// The real API's cover renderer, so screenshots show covers as users see
// them (the UI suite's mock answers with an empty image).
import { renderCoverSvg } from '../../../../apps/backend/src/book/cover/cover-svg';

async function realCovers(page: Page) {
  await page.route('**/book/*/cover.svg', (route) => {
    const id = Number(new URL(route.request().url()).pathname.split('/')[2]);
    const book = books.find((b) => b.id === id);
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: renderCoverSvg({
        title: book?.title ?? 'Untitled',
        author: book?.author ?? null,
      }),
    });
  });
}

const shots = process.env.MATRIX_SHOTS;

async function shot(page: Page, name: string) {
  if (!shots) return;
  const project = test.info().project.name;
  mkdirSync(join(shots, project), { recursive: true });
  await page.screenshot({
    path: join(shots, project, `${name}.png`),
    fullPage: true,
  });
}

async function noSidewaysScroll(page: Page, where: string) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
  );
  expect(
    overflow,
    `${where} scrolls sideways by ${overflow}px`
  ).toBeLessThanOrEqual(1);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`discover, search, read a chapter and reach sign-in (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await mockApi(page);
    await realCovers(page);

    await page.goto('/');
    await expect(page.getByText('Find your next book')).toBeVisible();
    await noSidewaysScroll(page, 'Discover');
    await shot(page, `1-discover-${colorScheme}`);

    await page.goto('/search?q=ellery');
    await expect(page.getByText('2 books found')).toBeVisible();
    await noSidewaysScroll(page, 'Search');
    await shot(page, `2-search-${colorScheme}`);

    // Open the first result by its title and land on that book's page.
    const first = page.locator('main ul li a[href^="/book/"]').first();
    const title = (await first.innerText()).trim();
    await first.click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(title);
    // The navigation follows: a book page belongs to Books, not Search.
    const nav = page.getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link', { name: 'Books' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    await expect(nav.getByRole('link', { name: 'Search' })).not.toHaveAttribute(
      'aria-current',
      'page'
    );
    await noSidewaysScroll(page, 'Book');
    await shot(page, `3-book-${colorScheme}`);

    await page.goto('/book/1/chapter/1');
    await expect(page.getByText('Chapter 1: Arrival')).toBeVisible();
    await noSidewaysScroll(page, 'Reader');
    await shot(page, `4-reader-${colorScheme}`);

    await page.goto('/library');
    await page
      .getByRole('link', { name: 'Sign in to see your reading lists' })
      .click();
    await expect(page).toHaveURL(/\/signin\?next=%2Flibrary/);
    await expect(page.getByText('New to BookVerse')).toBeVisible();
    await noSidewaysScroll(page, 'Sign in');
    await shot(page, `5-signin-${colorScheme}`);
  });
}
