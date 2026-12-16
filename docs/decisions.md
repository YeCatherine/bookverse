# Architecture decisions

Short records of the choices that shape BookVerse, newest last. Each says
what was decided, why, and what it costs.

## 1. Schema changes go through migrations, never `synchronize`

TypeORM migrations in `apps/backend/src/database/migrations` own the
schema; `synchronize` is off. The baseline migration adopts databases
created by the old `synchronize: true` setup in place. A `down()` that
would drop a table still holding rows refuses instead (`refuse-to-drop-data.ts`).
**Cost:** every schema change needs a migration and a revert test.

## 2. Release dates are calendar days

`releaseDate` is a MySQL `DATE` and the API returns `YYYY-MM-DD`; the
connection time zone is UTC for timestamps. Suites run in Los Angeles and
Kiritimati to prove a date never moves a day.

## 3. Covers are generated, not uploaded

`GET /book/:id/cover.svg` draws a cover from the title, author and a
palette, with an ETag on its content. No binary assets or uploads; the
illustrated covers in the concept are not reproduced.

## 4. REST for the editor and accounts, GraphQL for the catalogue

REST stays the write API and keeps its contract. Catalogue reads are also
offered as GraphQL (Relay connections, a DataLoader per request, depth 7
and cost 2000 limits, CSRF protection, no stack traces). The committed
`schema.graphql` is checked against the code by a unit test.

## 5. Sessions in an httpOnly cookie, CSRF header on every change

Accounts sign in to a server-side session (hashed token in `session`),
sent as an httpOnly, SameSite=Lax cookie that page scripts cannot read.
Every state-changing request also needs `X-BookVerse-CSRF`. Reading
lists, progress and notes are checked for ownership on the server.

## 6. Editors change the catalogue

Reading is public. Creating, editing and deleting books and authors needs
the `editor` role (401 signed out, 403 for readers). Roles are granted
with `npm run account:role`; there is no self-service promotion.

## 7. Pages that matter to search are rendered on the server

Discover, book, author, search and chapter pages render on the server
from the API (`API_INTERNAL_BASE_URL`), with JSON-LD and canonical links.
Forms and the library are client components.

## 8. One design system: Forma

UI comes from `@forma/ui` (vendored tarball with a checksum,
`npm run verify:vendor`), BookVerse brand tokens, light and dark themes.
Contrast and keyboard behaviour are checked by axe (WCAG 2.2 AA) and
scripted keyboard, reflow and reduced-motion tests.

## 9. Tests own their databases

Every suite that needs MySQL starts a throw-away MySQL 8.0
(mysql-memory-server) on its own port, so no Docker, no shared database
and no production data. `seed:reset` refuses anything but a loopback,
allow-listed database.

## 10. Offline reading: downloads for permitted titles only

Each book has `offlineAllowed` (off unless an editor allows it, because
the rights holder must agree). `GET /book/:id/download` returns the whole
book only for those titles (403 otherwise). The browser keeps each copy as
one JSON entry in Cache Storage, checks free space first
(`navigator.storage.estimate`, leaving 5 MB spare), cleans up a write that
hits the quota, and asks for persistent storage. A service worker
(production builds only) keeps the Downloads page and the offline reader
and sends other pages to Downloads when there is no connection. Requests to
the API skip the worker through a static route: routed through its fetch
handler, Chromium dropped the reader's keepalive "save my place" request.
Downloads are per browser and not tied to the account.
