import { expect, test } from '@playwright/test';
import { mockApi } from './api-mock';

/**
 * Every route must arrive as server-rendered HTML and then hydrate
 * without React reporting a mismatch. Run after each framework upgrade.
 */
const routes: Array<{ path: string; ready: RegExp }> = [
  { path: '/', ready: /Books/ },
  { path: '/author', ready: /Elise Rowan/ },
  { path: '/book', ready: /The Quiet Grove/ },
  { path: '/author/1', ready: /Books by Elise Rowan/ },
  { path: '/search?q=grove', ready: /1 book found/ },
  { path: '/book/1', ready: /Release date: 2023-04-18/ },
  { path: '/book/1/chapter/1', ready: /Chapter 1: Arrival/ },
  { path: '/author/create', ready: /First Name/ },
  { path: '/book/create', ready: /Title/ },
  { path: '/author/1/edit', ready: /First Name/ },
  { path: '/book/1/edit', ready: /Title/ },
];

// Dev builds warn in words; production builds throw minified React
// errors 418-425, which are all hydration failures.
const hydrationProblem =
  /hydrat|did not match|server rendered html|text content does not match|minified react error #4(1[89]|2[0-5])/i;

for (const { path, ready } of routes) {
  test(`${path} is server-rendered and hydrates cleanly`, async ({
    page,
    request,
  }) => {
    // 1. Without JavaScript: the server sends a complete document with
    //    the layout already rendered.
    const html = await request.get(path);
    expect(html.status()).toBe(200);
    const body = await html.text();
    expect(body).toMatch(/^<!DOCTYPE html>/i);
    expect(body).toMatch(/<html lang="en"/);
    expect(body).toMatch(/<a[^>]+href="\/book"[^>]*>Books<\/a>/);

    // 2. In the browser: React hydrates it and reports no mismatch.
    const problems: string[] = [];
    page.on('console', (msg) => {
      if (
        ['error', 'warning'].includes(msg.type()) &&
        hydrationProblem.test(msg.text())
      ) {
        problems.push(msg.text());
      }
    });
    page.on('pageerror', (error) => problems.push(error.message));
    await mockApi(page, { signedInAs: 'editor' });
    await page.goto(path);
    // Client-side data loading only shows up once the page is hydrated.
    await expect(page.locator('body')).toContainText(ready);
    const version = await page.evaluate(
      () => (window as { next?: { version?: string } }).next?.version
    );
    test.info().annotations.push({ type: 'next', description: version });
    expect(problems).toEqual([]);
  });
}
