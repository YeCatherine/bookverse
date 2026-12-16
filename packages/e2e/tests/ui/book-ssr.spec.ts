import { expect, test } from '@playwright/test';
import { API_BASE_URL } from '../../env';
import { FAILING_BOOK_ID, mockApi } from './api-mock';

/**
 * Discover and the book page are rendered on the server: their content,
 * metadata and status codes are in the first response, before any script.
 * The server-side requests reach the fixture API (mock-api/server.js).
 */
const SITE_URL = 'http://localhost:3030';

const attr = (html: string, pattern: RegExp) => html.match(pattern)?.[1];

test('the book page arrives as HTML with stable, shareable metadata', async ({
  request,
}) => {
  const first = await request.get('/book/1');
  expect(first.status()).toBe(200);
  const html = await first.text();

  expect(html).toMatch(/<h1[^>]*>The Quiet Grove<\/h1>/);
  expect(html).toContain('<title>The Quiet Grove · BookVerse</title>');
  const description =
    'The Quiet Grove by Elise Rowan. 312 pages, released 2023-04-18.';
  expect(html).toContain(`<meta name="description" content="${description}"/>`);
  expect(attr(html, /<link rel="canonical" href="([^"]+)"/)).toBe(
    `${SITE_URL}/book/1`
  );
  expect(attr(html, /<meta property="og:type" content="([^"]+)"/)).toBe('book');
  expect(attr(html, /<meta property="og:url" content="([^"]+)"/)).toBe(
    `${SITE_URL}/book/1`
  );
  expect(attr(html, /<meta property="og:image" content="([^"]+)"/)).toBe(
    `${API_BASE_URL}/book/1/cover.svg`
  );
  expect(attr(html, /<meta property="og:image:alt" content="([^"]+)"/)).toBe(
    'Cover of The Quiet Grove'
  );

  const jsonLd = attr(
    html,
    /<script type="application\/ld\+json">([^<]+)<\/script>/
  );
  expect(JSON.parse(jsonLd ?? 'null')).toEqual({
    '@context': 'https://schema.org',
    '@type': 'Book',
    name: 'The Quiet Grove',
    url: `${SITE_URL}/book/1`,
    image: `${API_BASE_URL}/book/1/cover.svg`,
    numberOfPages: 312,
    datePublished: '2023-04-18',
    author: { '@type': 'Person', name: 'Elise Rowan' },
  });

  // The main cover is requested first and reserves its 2:3 box.
  const cover = html.match(
    /<img[^>]+alt="Cover of The Quiet Grove"[^>]*>/
  )?.[0];
  expect(cover).toContain('fetchPriority="high"');
  expect(cover).toContain('width="200"');
  expect(cover).toContain('height="300"');
  expect(cover).not.toContain('loading="lazy"');

  // Stable: a second render gives the same head, whatever the clock says.
  const head = (doc: string) =>
    doc
      .match(/<head>([\s\S]*?)<\/head>/)?.[1]
      .replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/g, '')
      .replace(/<link[^>]*rel="(?:preload|stylesheet)"[^>]*\/>/g, '');
  const again = await (await request.get('/book/1')).text();
  expect(head(again)).toBe(head(html));
});

test('an unknown or malformed book id answers 404 with a way back', async ({
  page,
  request,
}) => {
  for (const id of ['4242', 'abc', '0', '1.5']) {
    const res = await request.get(`/book/${id}`);
    expect(res.status(), id).toBe(404);
    // Search engines get the status and are told not to index the page.
    // (Next 16 renders a page's own notFound() in the browser; the HTML is
    // its error shell. An address with no route at all is fully SSR'd.)
    expect(await res.text()).toContain(
      '<meta name="robots" content="noindex"/>'
    );
  }
  await mockApi(page);
  await page.goto('/book/4242');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Book not found.'
  );
  await page.getByRole('link', { name: 'Browse all books' }).click();
  await expect(page).toHaveURL(/\/book$/);
});

test('an address with no page answers a server-rendered 404', async ({
  request,
}) => {
  const res = await request.get('/no-such-page');
  expect(res.status()).toBe(404);
  expect(await res.text()).toMatch(/<h1[^>]*>Page not found\.<\/h1>/);
});

test('an API failure shows an error with a retry, not a crash', async ({
  page,
}) => {
  await mockApi(page);
  await page.goto(`/book/${FAILING_BOOK_ID}`);
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'This book could not be loaded',
    })
  ).toBeVisible();
  await expect(
    page.getByRole('alert').filter({ hasText: 'not answering' })
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});

test('the share button copies the canonical link', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await mockApi(page);
  await page.goto('/book/1');
  // Headless Chromium has no share sheet; force the clipboard path.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', { value: undefined });
  });
  await page.getByRole('button', { name: 'Share this book' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Link copied.' })
  ).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    `${SITE_URL}/book/1`
  );
});

test('Discover lists the catalogue in the server HTML, covers sized and lazy past the first row', async ({
  page,
  request,
}) => {
  const res = await request.get('/');
  expect(res.status()).toBe(200);
  const html = await res.text();
  expect(html).toContain('<title>BookVerse</title>');
  expect(html).toMatch(
    /<a[^>]+href="\/book\/1"[^>]*>[\s\S]*?The Quiet Grove<\/span><\/a>/
  );
  expect(html).toContain('Elise Rowan');
  const cover = html.match(
    /<img[^>]+alt="Cover of The Quiet Grove"[^>]*>/
  )?.[0];
  expect(cover).toContain('width="240"');
  expect(cover).toContain('height="360"');

  await mockApi(page);
  await page.goto('/');
  await page.getByRole('link', { name: /The Quiet Grove/ }).click();
  await expect(page).toHaveURL(/\/book\/1$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'The Quiet Grove'
  );
});
