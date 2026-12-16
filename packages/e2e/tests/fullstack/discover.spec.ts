import { expect, test } from '@playwright/test';
import { API_BASE_URL } from '../../env';
import { createAuthor, createBook, resetData, asEditor } from './api';

test.beforeEach(async ({ request }) => {
  await resetData(request);
});

test('Discover and the book page are rendered on the server from the real API', async ({
  page,
  request,
}) => {
  const author = await createAuthor(request, 'Marin', 'Ellery');
  const book = await createBook(request, {
    title: 'The Cedar Letters',
    authorId: author.id,
    pageCount: 248,
    releaseDate: '2022-09-06',
  });

  // Without a browser: the data is already in the HTML.
  const discover = await (await request.get('/')).text();
  expect(discover).toMatch(
    new RegExp(
      `<a[^>]+href="/book/${book.id}"[^>]*>[\\s\\S]*?The Cedar Letters</span></a>`
    )
  );
  expect(discover).toContain('Marin Ellery');

  const detail = await request.get(`/book/${book.id}`);
  expect(detail.status()).toBe(200);
  const html = await detail.text();
  expect(html).toMatch(/<h1[^>]*>The Cedar Letters<\/h1>/);
  expect(html).toContain('<title>The Cedar Letters · BookVerse</title>');
  expect(html).toContain(
    `<link rel="canonical" href="http://localhost:3030/book/${book.id}"/>`
  );
  expect(html).toContain(
    `<meta property="og:image" content="${API_BASE_URL}/book/${book.id}/cover.svg"/>`
  );
  expect(html).toContain('"author":{"@type":"Person","name":"Marin Ellery"}');

  // In the browser the cover the metadata names really loads.
  await page.goto(`/book/${book.id}`);
  const cover = page.getByRole('img', { name: 'Cover of The Cedar Letters' });
  await expect
    .poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);

  // Once the book is deleted its address answers 404.
  const deleted = await request.delete(`${API_BASE_URL}/book/${book.id}`, {
    headers: await asEditor(),
  });
  expect(deleted.ok()).toBeTruthy();
  expect((await request.get(`/book/${book.id}`)).status()).toBe(404);
});

test('a title that looks like markup stays text in the page and its JSON-LD', async ({
  page,
  request,
}) => {
  const author = await createAuthor(request, 'Lena', 'Voss');
  const title = 'Notes </script><script>window.__pwned=1</script> & "Quotes"';
  const book = await createBook(request, {
    title,
    authorId: author.id,
    pageCount: 12,
    releaseDate: '2021-01-01',
  });

  const html = await (await request.get(`/book/${book.id}`)).text();
  const jsonLd = html.match(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/
  )?.[1];
  expect(jsonLd).not.toContain('</script');
  expect(JSON.parse(jsonLd ?? 'null').name).toBe(title);

  await page.goto(`/book/${book.id}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
  expect(
    await page.evaluate(() => (window as { __pwned?: number }).__pwned)
  ).toBeUndefined();
});
