import { expect, test } from '@playwright/test';
import { mockApi } from '../ui/api-mock';

/**
 * The pages a reader sees first, in both colour schemes, phone and desktop.
 * The fake API serves no cover images, so covers show their placeholder
 * frame (and any cover image that does load is masked); the real generated
 * covers are checked in tests/fullstack/cover.spec.ts.
 */
const pages: Array<{ name: string; path: string; ready: RegExp }> = [
  { name: 'home', path: '/', ready: /Find your next book/ },
  { name: 'catalogue', path: '/book', ready: /The Quiet Grove/ },
  { name: 'book', path: '/book/1', ready: /Release date: 2023-04-18/ },
  { name: 'reader', path: '/book/1/chapter/1', ready: /Chapter 1: Arrival/ },
  // The 3D bookcase is not here: its pixels depend on the graphics card.
  { name: 'search', path: '/search?q=ellery', ready: /2 books found/ },
  { name: 'signin', path: '/signin', ready: /New to BookVerse/ },
];

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [390, 1440]) {
    for (const { name, path, ready } of pages) {
      test(`${name} (${colorScheme}, ${width}px)`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
        await mockApi(page);
        await page.goto(path);
        await expect(page.locator('body')).toContainText(ready);
        await page.evaluate(() => document.fonts.ready);
        await expect(page).toHaveScreenshot(
          `${name}-${colorScheme}-${width}.png`,
          {
            fullPage: true,
          }
        );
      });
    }
  }
}

/** The Ctrl+K search palette open with results, over the home page. */
for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [390, 1440]) {
    test(`search palette (${colorScheme}, ${width}px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await mockApi(page);
      await page.route('**/graphql', async (route) => {
        const body = route.request().postDataJSON() as {
          operationName?: string;
        };
        if (body.operationName !== 'QuickSearch') return route.fallback();
        await route.fulfill({
          json: {
            data: {
              books: {
                edges: [
                  {
                    node: {
                      id: 2,
                      title: 'The Cedar Letters',
                      releaseDate: '2021-09-01',
                      author: { id: 2, firstName: 'Marin', lastName: 'Ellery' },
                    },
                  },
                  {
                    node: {
                      id: 3,
                      title: 'Harbour Lights',
                      releaseDate: '2019-06-12',
                      author: { id: 2, firstName: 'Marin', lastName: 'Ellery' },
                    },
                  },
                ],
              },
            },
          },
        });
      });
      await page.goto('/');
      await expect(page.locator('body')).toContainText(/Find your next book/);
      await page.evaluate(() => document.fonts.ready);
      await page.getByRole('button', { name: /Search books/ }).click();
      await page.keyboard.type('ellery');
      await expect(page.getByRole('status')).toHaveText('2 books found.');
      await expect(page).toHaveScreenshot(
        `palette-${colorScheme}-${width}.png`
      );
    });
  }
}
