import { expect, test } from '@playwright/test';
import { mockApi } from './api-mock';

// A short scroll leaves the top of the next page on screen, and the router
// then kept the old position: the book opened with its cover cut off.
for (const width of [390, 1200]) {
  for (const from of ['/', '/book', '/shelves']) {
    test(`a book opened from a scrolled ${from} starts at the top (${width}px)`, async ({
      page,
    }) => {
      // The shelves draw 3D, slowly without a graphics card.
      if (from === '/shelves') test.setTimeout(120_000);
      // Low enough for the short test catalogue to scroll.
      await page.setViewportSize({
        width,
        height: from === '/book' ? 400 : 750,
      });
      await mockApi(page);
      await page.goto(from, { waitUntil: 'networkidle' });
      const link = page.locator('main a[href="/book/1"]').last();
      for (const distance of [60, 210]) {
        await expect(link).toBeVisible();
        await page.evaluate((y) => window.scrollTo(0, y), distance);
        expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
        // A click from the page itself, so the test tool scrolls nothing.
        await link.evaluate((a: HTMLElement) => a.click());
        await expect(page.getByText(/^Release date/)).toBeVisible({
          timeout: 60_000,
        });
        // The position is final only once the page has its full height.
        await page.waitForTimeout(500);
        expect(await page.evaluate(() => window.scrollY)).toBe(0);
        await page.goto(from, { waitUntil: 'networkidle' });
      }
    });
  }
}

test('going back returns to the place on the page before', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 500 });
  await mockApi(page);
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.evaluate(() => window.scrollTo(0, 210));
  await page
    .locator('main a[href="/book/1"]')
    .last()
    .evaluate((a: HTMLElement) => a.click());
  await expect(page.getByText(/^Release date/)).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.goBack();
  await expect(page.getByText('From the catalogue')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(210);
});
