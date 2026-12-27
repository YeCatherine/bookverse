import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { mockApi } from './api-mock';

/**
 * Every page passes axe's WCAG 2.2 A/AA rules, colour contrast included, in
 * both colour schemes at phone and desktop widths. Set E2E_SCREENSHOT_DIR to
 * also keep a full-page screenshot of each case.
 */
const routes: Array<{ path: string; ready: RegExp }> = [
  { path: '/', ready: /Find your next book/ },
  { path: '/book', ready: /The Quiet Grove/ },
  { path: '/author', ready: /Elise Rowan/ },
  { path: '/shelves', ready: /On these shelves/ },
  { path: '/book/1', ready: /Release date: 2023-04-18/ },
  { path: '/author/1', ready: /Books by Elise Rowan/ },
  { path: '/book/1/chapter/1', ready: /Chapter 1: Arrival/ },
  { path: '/book/4242', ready: /Book not found\./ },
  { path: '/author/create', ready: /First Name/ },
  { path: '/book/create', ready: /Elise Rowan/ },
  { path: '/author/1/edit', ready: /First Name/ },
  { path: '/book/1/edit', ready: /Elise Rowan/ },
  { path: '/author/1/delete', ready: /Yes, Delete/ },
  { path: '/book/1/delete', ready: /Yes, Delete/ },
  { path: '/signin', ready: /New to BookVerse/ },
  { path: '/signup', ready: /At least 12 characters/ },
  { path: '/library', ready: /Sign in to see your reading lists/ },
  { path: '/search', ready: /narrow by author or release year/ },
  { path: '/search?q=ellery', ready: /2 books found/ },
  { path: '/search?q=zzz&author=2', ready: /No books match this search/ },
];

const screenshotDir = process.env.E2E_SCREENSHOT_DIR;

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [390, 1440]) {
    for (const { path, ready } of routes) {
      test(`${path} is accessible (${colorScheme}, ${width}px)`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ colorScheme });
        // Catalog forms are for editors; other pages are checked signed out.
        await mockApi(page, {
          signedInAs: /\/(create|edit|delete)$/.test(path)
            ? 'editor'
            : undefined,
        });
        await page.goto(path);
        await expect(page.locator('body')).toContainText(ready);

        if (screenshotDir) {
          mkdirSync(screenshotDir, { recursive: true });
          const name =
            path.replace(/\W+/g, '_').replace(/^_|_$/g, '') || 'home';
          await page.screenshot({
            path: join(screenshotDir, `${name}-${colorScheme}-${width}.png`),
            fullPage: true,
          });
        }

        const { violations } = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        expect(
          violations.map(
            (v) =>
              `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`
          )
        ).toEqual([]);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth
          ),
          'no horizontal scrolling'
        ).toBe(true);
      });
    }
  }
}
