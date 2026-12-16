/*
 * BookVerse service worker. It keeps the app shell that offline reading
 * needs (the Downloads page, the offline reader and their scripts) and
 * sends other pages to Downloads when there is no connection. Downloaded
 * books themselves are stored by the page (src/lib/offline.ts) in the
 * downloads cache, which this worker never deletes.
 *
 * Only same-origin GET requests are handled: API calls (another origin,
 * with credentials) always go to the network.
 */
const SHELL_CACHE = 'bookverse-shell-v1';
const DOWNLOADS_CACHE = 'bookverse-downloads-v1';
const OFFLINE_PAGES = ['/downloads', '/downloads/read'];
const OFFLINE_FALLBACK = '/downloads?offline=1';

/** Same-origin script and style URLs a page references. */
function assetsIn(html) {
  const urls = new Set();
  const pattern = /(?:src|href)="(\/_next\/static\/[^"]+)"/g;
  let match;
  while ((match = pattern.exec(html))) urls.add(match[1]);
  return [...urls];
}

/** Caches a page and everything it loads, so it opens without a network. */
async function cachePage(cache, path) {
  const res = await fetch(path, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${path} answered ${res.status}`);
  const html = await res.clone().text();
  await cache.put(path, res);
  await Promise.all(
    assetsIn(html).map(async (url) => {
      if (!(await cache.match(url))) await cache.add(url);
    }),
  );
}

self.addEventListener('install', (event) => {
  // Requests to other origins (the API) skip this worker entirely where
  // the browser supports static routes. Routed through a fetch handler,
  // the reader's keepalive "save my place" request on leaving a page was
  // dropped in Chromium even though the handler ignores it.
  if (event.addRoutes && typeof URLPattern === 'function') {
    try {
      const here = new URL(self.location.href);
      event.addRoutes({
        condition: {
          not: {
            urlPattern: new URLPattern({
              protocol: here.protocol.replace(':', ''),
              hostname: here.hostname,
              port: here.port,
            }),
          },
        },
        source: 'network',
      });
    } catch {
      // Older static-routing support: the fetch handler still skips them.
    }
  }
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      for (const path of OFFLINE_PAGES) await cachePage(cache, path);
      for (const icon of ['/icons/icon-192.png', '/icons/icon-512.png']) {
        await cache.add(icon);
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name !== SHELL_CACHE && name !== DOWNLOADS_CACHE) {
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

  // Hashed build files never change: the cached copy is the right one.
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        const res = await fetch(request);
        if (res.ok) {
          const cache = await caches.open(SHELL_CACHE);
          await cache.put(request, res.clone());
        }
        return res;
      })(),
    );
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(request);
          // Keep the offline pages as fresh as the last visit.
          if (res.ok && OFFLINE_PAGES.includes(url.pathname)) {
            const cache = await caches.open(SHELL_CACHE);
            await cache.put(url.pathname, res.clone());
          }
          return res;
        } catch {
          const cached = await caches.match(url.pathname, {
            cacheName: SHELL_CACHE,
          });
          return cached || Response.redirect(OFFLINE_FALLBACK, 302);
        }
      })(),
    );
  }
});
