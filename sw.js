/*
 * Service worker of the GitHub Pages demo. Everything the site needs is a
 * file under its folder, so whatever was opened once opens again without a
 * connection; the pages below are kept from the first visit. Downloaded books
 * are stored by the page (src/lib/offline.ts) and never deleted here.
 */
const CACHE = 'bookverse-pages-my6q2h6m';
const DOWNLOADS_CACHE = 'bookverse-downloads-v1';
const BASE = new URL('./', self.location.href).pathname;
const PAGES = ['', 'book/', 'library/', 'downloads/', 'downloads/read/'];
const FILES = ['api/book.json', 'api/cards.json', 'icons/icon-192.png'];

/** Caches a page with the scripts, styles and fonts it names. */
async function keepPage(cache, path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${path} answered ${res.status}`);
  const html = await res.clone().text();
  await cache.put(path, res);
  const assets = new Set(
    Array.from(
      html.matchAll(/(?:src|href)="([^"]+\/_next\/static\/[^"]+)"/g),
    ).map((match) => match[1]),
  );
  for (const url of assets) {
    if (!(await cache.match(url))) await cache.add(url);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      for (const page of PAGES) await keepPage(cache, BASE + page);
      await cache.addAll(FILES.map((file) => BASE + file));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Other sites of this account share the origin: touch only our own.
      for (const name of await caches.keys()) {
        if (name.startsWith('bookverse-pages-') && name !== CACHE) {
          await caches.delete(name);
        }
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(BASE)) return;
  event.respondWith(answer(request, url));
});

async function answer(request, url) {
  const cache = await caches.open(CACHE);
  // The query only tells a page what to show, so one copy serves them all.
  const key = url.origin + url.pathname;
  const kept = await cache.match(key);
  // Hashed build files never change: the kept copy is the right one.
  if (kept && url.pathname.includes('/_next/static/')) return kept;
  try {
    const res = await fetch(request);
    if (res.status === 200 && !res.redirected) {
      await cache.put(key, res.clone());
    }
    return res;
  } catch (error) {
    if (kept) return kept;
    if (request.mode === 'navigate') {
      return Response.redirect(`${BASE}downloads/?offline=1`, 302);
    }
    throw error;
  }
}
