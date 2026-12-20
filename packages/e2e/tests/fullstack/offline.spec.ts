import {
  chromium,
  expect,
  test,
  type BrowserContext,
  type Page,
} from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { API_BASE_URL, FRONTEND_MODE, FRONTEND_URL } from '../../env';
import { expectAccessible } from './accessible';
import { asEditor, createAuthor, resetData } from './api';
import { chapterBody, createChapter } from './readers';

/**
 * Installable PWA and offline downloads (B16), against the production
 * build: the service worker only registers there. A persistent browser
 * profile stands for the device, so closing and relaunching it is a real
 * browser restart.
 */
test.skip(
  FRONTEND_MODE !== 'production',
  'the service worker is registered in production builds only'
);

let allowedId: number;
let onlineOnlyId: number;

test.beforeEach(async ({ request }) => {
  await resetData(request);
  const author = await createAuthor(request, 'Elise', 'Rowan');
  const create = async (title: string, offlineAllowed: boolean) => {
    const res = await request.post(`${API_BASE_URL}/book`, {
      data: {
        title,
        authorId: author.id,
        pageCount: 212,
        releaseDate: '2023-04-18',
        offlineAllowed,
      },
      headers: await asEditor(),
    });
    expect(res.status()).toBe(201);
    return ((await res.json()) as { id: number }).id;
  };
  allowedId = await create('The Pear Ledger', true);
  onlineOnlyId = await create('Notes from the Lower Field', false);
  for (const bookId of [allowedId, onlineOnlyId]) {
    for (const position of [1, 2]) {
      await createChapter(request, {
        bookId,
        position,
        title: position === 1 ? 'Arrival' : 'The Ledger',
        body: chapterBody(position),
      });
    }
  }
});

const profiles: string[] = [];
const device = () => {
  const dir = mkdtempSync(join(tmpdir(), 'bookverse-device-'));
  profiles.push(dir);
  return dir;
};
test.afterAll(() => {
  for (const dir of profiles.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const launch = (dir: string, offline = false) =>
  chromium.launchPersistentContext(dir, {
    baseURL: FRONTEND_URL,
    offline,
    serviceWorkers: 'allow',
  });

/**
 * Downloads need a signed-in reader (the offline-reading right is
 * checked on the server). Signs a new reader up in this browser profile,
 * so the session cookie lives on the "device" like a real sign-in.
 */
async function signInReader(context: BrowserContext) {
  const email = `reader-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}@example.test`;
  const res = await context.request.post(`${API_BASE_URL}/auth/register`, {
    headers: { 'x-bookverse-csrf': '1', origin: FRONTEND_URL },
    data: {
      email,
      displayName: 'Offline Reader',
      password: 'a long synthetic passphrase',
    },
  });
  expect(res.status()).toBe(201);
}

/** Waits until the worker controls the page and has the offline shell. */
async function workerReady(page: Page) {
  await page.waitForFunction(
    async () =>
      Boolean(navigator.serviceWorker.controller) &&
      Boolean(
        await (await caches.open('bookverse-shell-v1')).match('/downloads/read')
      ),
    undefined,
    { timeout: 30_000 }
  );
}

async function download(page: Page, bookId: number) {
  await signInReader(page.context());
  await page.goto(`/book/${bookId}`);
  await workerReady(page);
  await page
    .getByRole('button', { name: 'Download for offline reading' })
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Saved' })
  ).toContainText('Saved “The Pear Ledger” on this device');
  await expect(page.getByText(/On this device · \d+ (B|KB)/)).toBeVisible();
}

test('the app is installable', async () => {
  const context = await launch(device());
  const page = await context.newPage();
  await page.goto('/');
  await workerReady(page);
  const manifest = await (
    await page.request.get('/manifest.webmanifest')
  ).json();
  expect(manifest).toMatchObject({
    name: 'BookVerse',
    start_url: '/',
    display: 'standalone',
  });
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(
    expect.arrayContaining(['192x192', '512x512'])
  );
  const cdp = await context.newCDPSession(page);
  const { installabilityErrors } = await cdp.send(
    'Page.getInstallabilityErrors'
  );
  expect(installabilityErrors).toEqual([]);
  await context.close();
});

test('a permitted book is read offline after the browser restarts', async () => {
  const profile = device();
  let context: BrowserContext = await launch(profile);
  const page = await context.newPage();
  // Online-only titles do not offer the button, and their text is never
  // requested for download.
  const downloads: string[] = [];
  page.on('request', (r) => {
    if (
      r.url().startsWith(`${API_BASE_URL}/book/`) &&
      r.url().endsWith('/download')
    ) {
      downloads.push(r.url());
    }
  });
  await page.goto(`/book/${onlineOnlyId}`);
  await expect(
    page.getByText(
      'Online only: the rights for this title do not allow downloads.'
    )
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Download for offline reading' })
  ).toHaveCount(0);

  await download(page, allowedId);
  expect(downloads).toEqual([`${API_BASE_URL}/book/${allowedId}/download`]);
  await context.close();

  // Restart with no network at all.
  context = await launch(profile, true);
  const offline = await context.newPage();
  await offline.goto('/downloads');
  await expect(offline.getByText('You are offline.')).toBeVisible();
  const list = offline.getByRole('list', { name: 'Downloaded books' });
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list).toContainText('The Pear Ledger');
  await expect(list).toContainText('2 chapters');
  await expectAccessible(offline);

  await list.getByRole('link', { name: 'Read The Pear Ledger' }).click();
  await expect(
    offline.getByRole('heading', { name: 'Chapter 1: Arrival' })
  ).toBeVisible();
  await expect(offline.locator('#p1')).toContainText(
    chapterBody(1).split('\n\n')[0]
  );
  await offline.getByRole('button', { name: 'Next: The Ledger' }).click();
  await expect(
    offline.getByRole('heading', { name: 'Chapter 2: The Ledger' })
  ).toBeVisible();
  expect(offline.url()).toContain(
    `/downloads/read?book=${allowedId}&chapter=2`
  );

  // A reload of the reader still works offline, at the same chapter.
  await offline.reload();
  await expect(
    offline.getByRole('heading', { name: 'Chapter 2: The Ledger' })
  ).toBeVisible();

  // Pages that need the server send the reader to their downloads.
  await offline.goto(`/book/${onlineOnlyId}`);
  await expect(offline).toHaveURL(/\/downloads\?offline=1$/);
  await expect(offline.getByText('You are offline.')).toBeVisible();
  await context.close();
});

test('a download that does not fit is refused and stores nothing', async () => {
  const context = await launch(device());
  // A device that is nearly full: 1 MB of quota left.
  await context.addInitScript(() => {
    const estimate = async () => ({ quota: 1024 * 1024, usage: 0 });
    Object.defineProperty(navigator.storage, 'estimate', { value: estimate });
  });
  const page = await context.newPage();
  await signInReader(context);
  await page.goto(`/book/${allowedId}`);
  await page
    .getByRole('button', { name: 'Download for offline reading' })
    .click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Not enough space' })
  ).toContainText(
    /Not enough space on this device: the book needs \d+ (B|KB), and about 1\.0 MB is free/
  );
  await expect(
    page.getByRole('button', { name: 'Download for offline reading' })
  ).toBeVisible();
  const stored = await page.evaluate(
    async () =>
      (await (await caches.open('bookverse-downloads-v1')).keys()).length
  );
  expect(stored).toBe(0);
  await page.goto('/downloads');
  await expect(page.getByText('No books are downloaded yet.')).toBeVisible();
  await context.close();
});

test('removing a download frees it from the device', async () => {
  const profile = device();
  const context = await launch(profile);
  const page = await context.newPage();
  await download(page, allowedId);

  await page.goto('/downloads');
  await page.getByRole('button', { name: 'Remove The Pear Ledger' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'Removed “The Pear Ledger” from this device.'
  );
  await expect(page.getByText('No books are downloaded yet.')).toBeVisible();
  expect(
    await page.evaluate(
      async () =>
        (await (await caches.open('bookverse-downloads-v1')).keys()).length
    )
  ).toBe(0);

  // The book page offers the download again, and the reader says it is gone.
  await page.goto(`/book/${allowedId}`);
  await expect(
    page.getByRole('button', { name: 'Download for offline reading' })
  ).toBeVisible();
  await context.setOffline(true);
  await page.goto(`/downloads/read?book=${allowedId}&chapter=1`);
  await expect(
    page.getByRole('heading', { name: 'Not on this device' })
  ).toBeVisible();
  await context.close();
});
