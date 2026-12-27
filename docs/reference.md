# BookVerse reference

Set-up steps, commands and API notes, moved here unchanged from the project
README (links to sibling documents fixed). The [README](../README.md) is
the overview; see also the [measured results](results.md), the
[defects found](defects.md) and the [limitations](limitations.md).

## Reference: set up, commands and API notes

1. [Requirements](#requirements)
2. [Preliminary Work](#preliminary-work)
3. [Monorepo (Nx)](#monorepo-nx)
4. [Project Initialization](#project-initialization)
5. [Quick Start](#quick-start)
6. [Clean Install (reproducible)](#clean-install-reproducible)

### Requirements:

Ensure the following prerequisites are met for a smooth setup:

1. Docker must be installed on your system.
2. Node.js must match `.nvmrc` (24.24.0, the current Node 24 LTS), or NVM (Node Version Manager) should be installed.

### Preliminary Work

Follow these steps to prepare your environment:

1. **Docker Setup:**

   - Install and run the latest version of Docker.
   - Start services: Execute `docker-compose up -d`.
   - Adminer will be available at the following URL: `http://localhost:8081`.

2. **Node Version Check and Setup:**
   - Verify Node.js version: Execute `node -v`. The expected version is the one pinned in `.nvmrc` (`v24.24.0`).
   - If not installed, use NVM to install and use the correct version:
     ```
     nvm install
     nvm use
     ```

## Monorepo (Nx)

Nx 24 runs every project in the repository: the npm workspaces
(`apps/*`, `packages/*`) are discovered from their `package.json` files and
the Expo app, which stays outside the workspaces with its own lockfile, from
`mobile/project.json`. Each project keeps its own toolchain (Nest CLI and
Jest, Next.js and Vitest, Playwright and `node --test`, Expo and Vitest); Nx
adds the dependency graph, caching of build, lint, typecheck and test, and
`nx affected`. It runs locally only (`neverConnectToCloud`).

```mermaid
flowchart LR
  anchors["@bookverse/annotations<br/>type:lib"]
  web["book-author-frontend<br/>type:app · web"]
  mobile["bookverse-mobile<br/>type:app · mobile"]
  e2e["e2e<br/>type:app · web · role:e2e"]
  api["backend<br/>type:service · server"]
  web --> anchors
  mobile --> anchors
  e2e --> web
  e2e --> api
```

The arrows are build dependencies. At run time the web and native apps call
the API over HTTP. `scripts/workspace.test.mjs` (part of `npm test`) reads
the graph and enforces the rules behind it: libraries depend only on
libraries, services never on apps, and apps are peers. The one exception is
the e2e suite, which drives the web app. The native app reaches shared code
only through packages (`@bookverse/annotations`), never by importing the web
app; because Nx does not see relative imports that leave `mobile/`, the test
also checks the native app's sources and its Metro `watchFolders`.

```bash
npm run build             # nx run-many -t build (Nest to dist/, next build)
npm test                  # nx run-many -t test, then the graph rules
npm run typecheck         # tsc in every project
npm run lint              # ESLint in every project
npm run affected          # lint, typecheck and test only what changed since master
npm run graph             # the Nx project graph in the browser
npx nx run-many -t test --projects=backend   # one project
npx nx reset              # clear the local cache (.nx/)
```

## Project Initialization:

- Install project dependencies: Execute `npm install`.
- Start the project: Execute `npm run dev`.
- Upon successful start, you will have access to the following URLs:
  - Nest.js backend: `http://localhost:3000`
  - Nest.js Swagger documentation: `http://localhost:3000/api` (not served when `NODE_ENV=production`)
  - Next.js frontend: `http://localhost:3030`
  - copy .env.example to .env and add your own credentials for root and for backend.
  - `cp ./apps/frontend/.env.example ./apps/frontend/.env.local`

## Quick Start

For a quick setup, run the following commands in your terminal:

```bash
docker-compose up -d
nvm install
nvm use
npm install
cp .env.example .env
cp ./apps/backend/.env.example ./apps/backend/.env
cp ./apps/frontend/.env.example ./apps/frontend/.env.local
npm run dev
open http://localhost:3030
npm run test
```

This will start all necessary services and open the frontend in your default browser.

## Demo in five minutes (local, no Docker)

Runs the real API on a throw-away MySQL with the fictional sample catalog
and two demo accounts, and the production build of the web app. Needs
Node from `.nvmrc`; the MySQL server binary is downloaded once.

```bash
nvm install && nvm use
HUSKY=0 npm ci
npm run demo:api -w apps/backend    # terminal 1: API on :5302, data gone when stopped
npm run demo -w apps/frontend       # terminal 2: builds, then serves :5301
open http://localhost:5301
```

Try: search for "ellery" on Discover, open a book and read a chapter
(highlight a sentence, add a note), then sign in as
`reader@example.test` / `bookverse-demo` to save books to shelves. Sign
in as `editor@example.test` (same password) to add, edit or delete books
and authors, with a live preview of the book. Readers who open those
screens are told only editors can.

Architecture decisions: [decisions.md](decisions.md). Undoing a
release: [rollback.md](rollback.md).

Named local URLs instead of ports ([portless](https://github.com/vercel-labs/portless)):

```bash
npm run proxy:start                       # once: plain HTTP on :1355, no sudo, nothing added to the trust store
npm run demo:api:named -w apps/backend    # http://api.bookverse.localhost:1355
npm run dev:named -w apps/frontend        # http://bookverse.localhost:1355
```

## Clean Install (reproducible)

Use the lockfile and the pinned runtime. `HUSKY=0` skips `husky install` in the
`prepare` script, so a clean install never rewrites your local git config
(`core.hooksPath`); enable the hooks deliberately with `npx husky install` when
you want them.

```bash
nvm install && nvm use          # Node 24.24.0 from .nvmrc
HUSKY=0 npm ci                  # installs all workspaces from package-lock.json
(cd mobile && npm ci)           # the Expo app, from mobile/package-lock.json
```

### Commands

| Command                             | Where           | What it does                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                       | root            | `nx run-many -t dev`: Nest backend + Next frontend                                                                                                                                                                                                                                                                                                               |
| `npm test`                          | root            | `nx run-many -t test`: backend unit tests (Jest), frontend component tests (Vitest), the anchor rules and the e2e package's config and unit tests (`node --test`), the native app's unit tests (Vitest); then the graph rules in `scripts/workspace.test.mjs`                                                                                                    |
| `npm run eslint`                    | root            | ESLint over the repository                                                                                                                                                                                                                                                                                                                                       |
| `npm run prettier`                  | root            | Prettier check                                                                                                                                                                                                                                                                                                                                                   |
| `npm run build`                     | `apps/backend`  | `nest build` to `apps/backend/dist`                                                                                                                                                                                                                                                                                                                              |
| `npm run test:e2e`                  | `apps/backend`  | backend e2e tests against a throw-away MySQL 8.0 on port `TEST_MYSQL_PORT` (default 5309); the server binary is downloaded once into the OS temp directory, Docker is not needed                                                                                                                                                                                 |
| `npm run build`                     | `apps/frontend` | `next build`                                                                                                                                                                                                                                                                                                                                                     |
| `npm run lint`                      | `apps/frontend` | `next lint`                                                                                                                                                                                                                                                                                                                                                      |
| `npm run typecheck`                 | `apps/frontend` | `tsc --noEmit`                                                                                                                                                                                                                                                                                                                                                   |
| `npm run e2e:ui -w e2e`             | root            | Playwright UI tests (`packages/e2e/tests/ui`): `next dev` on `FRONTEND_PORT` (default 5301) with the API mocked at `API_PORT` (default 5302). An occupied `FRONTEND_PORT` fails the run at once; set `E2E_REUSE_FRONTEND=true` to reuse a `next dev` you started yourself with the same `NEXT_PUBLIC_API_BASE_URL` (production runs never reuse)                 |
| `npm run e2e:fullstack -w e2e`      | root            | Playwright full-stack tests: real API on `API_PORT` backed by a throw-away MySQL on `TEST_MYSQL_PORT` (default 5309), plus `next dev`; the API port must be free                                                                                                                                                                                                 |
| `npm run e2e -w e2e`                | root            | both suites. Run `npx playwright install chromium` once                                                                                                                                                                                                                                                                                                          |
| `npm run e2e:fullstack:prod -w e2e` | root            | the full-stack suite against `next build` + `next start` instead of `next dev` (`e2e:ui:prod` does the same for the UI suite); set `E2E_FRONTEND=production` to use it with any Playwright command                                                                                                                                                               |
| `npm run e2e:visual -w e2e`         | root            | Visual regression: 6 key pages × light/dark × 390/1440 px on the production build, compared with `packages/e2e/tests/visual/__screenshots__`; update with `-- --update-snapshots` and review each changed image                                                                                                                                                  |
| `npm run perf -w e2e`               | root            | Lighthouse budgets: production build against the real API on a throw-away MySQL with the sample catalog (`scripts/serve-lighthouse.sh`, ports 5311/5312/5318), 3 runs of `/`, `/book/1`, `/search`, `/signin`. Fails below 100 for accessibility or best practices, above 0.1 CLS, 185 KB script or 255 KB total; warns below 0.9 performance or above 2.5 s LCP |
| `npm test -w apps/frontend`         | root            | Component tests (Vitest, React Testing Library, jsdom) in `apps/frontend/src/**/*.test.tsx`: sharing fallbacks, the reading-place notice, editor-only forms, reordering with rollback                                                                                                                                                                            |

### Database migrations

The schema is owned by TypeORM migrations in
`apps/backend/src/database/migrations` (`synchronize` is off). Pending
migrations run when the API starts; set `DB_MIGRATIONS_RUN=false` to run
them yourself:

```bash
cd apps/backend
npm run migration:show     # applied / pending
npm run migration:run      # apply pending migrations
npm run migration:revert   # undo the last migration
```

Load the fictional sample catalog (6 authors, 12 books, 9 chapters of
original sample text) into your local
database. It is idempotent: authors and books are matched by name and
title, so running it again creates nothing new and keeps other records.
`seed:reset` empties every table first, so it needs `--yes-reset` and
runs only against a database on this machine (`MYSQL_HOST` localhost,
127.0.0.1 or ::1) named `mydb`, `bookverse_dev` or `bookverse_test`,
and never with `NODE_ENV=production`. Anything else is refused before
any data is touched. The host check cannot recognise a remote database
reached through an SSH tunnel or port forward, which also looks like
`127.0.0.1`. The database-name allow-list and the explicit `--yes-reset`
are the real safeguards, so never give a shared or production database
one of those names:

Like the API, the seed applies pending migrations first; with
`DB_MIGRATIONS_RUN=false` it refuses instead of changing the schema.

```bash
npm run seed                        # in apps/backend
npm run seed:reset -- --yes-reset   # wipe local data, then seed
```

A database created by the old `synchronize: true` setup adopts the
migrations in place: the baseline migration only creates missing tables,
so existing rows are kept.

That old setup wrote release dates in the API server's local time, so a book
released on 2023-01-01 and saved in Los Angeles is stored as
`2022-12-31 16:00:00`. Dates stored at midnight migrate as they are. If any
has a time of day, `BookReleaseDateAsDate` stops before changing anything and
asks for the offset the old API ran at. Back the database up, then name it
for that one run:

```bash
RELEASE_DATE_SOURCE_OFFSET=-08:00 npm run migration:run   # in apps/backend
```

Use the zone's standard (winter) offset; dates saved an hour ahead of it in
summer time land on the right day too. `+00:00` keeps the stored days. The
API applies pending migrations when it starts, so it stops with the same
message until this is done.

Reverting never deletes data: a migration whose `down()` would drop a
table that still holds rows (the baseline's `author` and `book`, or
`chapter`) stops with an error and changes nothing.

### Editors

Reading the catalog is public. Creating, editing and deleting books and
authors needs a signed-in **editor**: anonymous requests get 401, readers
get 403, and every change also needs the `X-BookVerse-CSRF` header. New
accounts are readers; promote one (it must exist, so sign up first):

```bash
npm run account:role -- --email you@example.test --role editor   # in apps/backend
npm run account:role -- --email you@example.test --role reader   # take it back
```

The create and edit book forms show a draft preview of how the book will
appear before it is saved.

### API contract notes

- `GET /author` and `GET /book` take `page` and `limit` query parameters
  and answer `{ data, count, currentPage, totalPages }`. Since the global
  `ValidationPipe` (`transform: true`) was added, `currentPage` is a JSON
  number (`1`), not the string (`"1"`) it was before. `GET /book` caps
  `limit` at 100, as the GraphQL catalogue does.
- Books are created and updated with `authorId` (a number). An `author`
  field is ignored, like any other unknown field.
- `releaseDate` is a calendar day: send and receive `"YYYY-MM-DD"`
  (date-times and impossible days such as `2023-02-30` answer `400`).
  `createdAt` and `updatedAt` are UTC instants (`...Z`). MySQL must run
  with `time_zone` `+00:00`, as the official Docker image does. Check
  with `npm run test:e2e:timezones` (in `apps/backend`) and
  `npm run e2e:fullstack:timezones -w e2e`, which repeat the suites with
  the API and the browser in `America/Los_Angeles` and
  `Pacific/Kiritimati`.
- `GET /book/:id/chapters` lists a book's chapters in reading order
  (`id`, `position`, `title`); `GET /book/:id/chapters/:position` returns
  one with its `body` (paragraphs separated by a blank line) and the
  `previous` / `next` chapter (`null` at either end). Chapters are
  read-only through the API and are deleted with their book.
- `GET /book/:id/cover.svg` draws the book's cover from its title and
  author. It sends an `ETag`; repeat requests with `If-None-Match` get
  `304` until the title or author changes.
- Errors: unknown ids answer `404`, invalid input `400`, and deleting an
  author who still has books `409`.

### GraphQL catalog

The API also serves a read-only GraphQL catalog at `POST /graphql`
(the REST endpoints are unchanged):

```graphql
query {
  books(first: 10, after: null) {
    totalCount
    pageInfo {
      hasNextPage
      endCursor
    }
    edges {
      cursor
      node {
        id
        title
        pageCount
        releaseDate
        author {
          firstName
          lastName
        }
      }
    }
  }
  book(id: 1) {
    title
  }
}
```

- Pages are ordered by id. Pass `pageInfo.endCursor` as `after` to get
  the next page. `first` is 1–100 (default 10); cursors are opaque.
- `authors(first, after)` and `author(id)` work the same way.
  `Author.books` lists an author's books in id order.
- The authors of a page, and the books of a page of authors, are each
  loaded with one batched query.
- The schema is committed as `apps/backend/schema.graphql` for typed
  clients. A unit test fails when the code and that file differ; run
  `npm run graphql:schema` in `apps/backend` to regenerate it.
- `books(filter: { query, authorId, releasedFrom, releasedTo })` narrows
  the list (all optional, combined with AND); `totalCount` counts the
  matches. Every word of `query` must appear in the title or the author's
  first or last name, ignoring case and accents (MySQL's default
  collation); `%` and `_` are plain characters. Years are inclusive, and
  `releasedFrom` after `releasedTo` is `BAD_USER_INPUT`.
- Bad input (an invalid cursor, `first` out of range) returns code
  `BAD_USER_INPUT`. Error responses never contain stack traces.
- Apollo's CSRF prevention is on: send `Content-Type: application/json`.
  A plain `GET` query without a preflight header is refused.

### Accounts and reading lists

Readers sign up and keep shelves and their own reading lists. The catalog (authors,
books, chapters, GraphQL) stays public, and its REST writes are
unchanged until the editorial role arrives.

| Route                                         | Does                                                        |
| --------------------------------------------- | ----------------------------------------------------------- |
| `POST /auth/register`                         | `{ email, displayName, password }` → `201` account + cookie |
| `POST /auth/login`                            | `{ email, password }` → `200` account + cookie              |
| `POST /auth/logout`                           | `204`, ends the session and clears the cookie               |
| `GET /auth/me`                                | the signed-in account, else `401`                           |
| `GET /library/lists`                          | shelves, then own lists, each with `kind` and `bookCount`   |
| `POST /library/lists`                         | `{ name }` → `201` new list                                 |
| `GET` / `PATCH` / `DELETE /library/lists/:id` | read, rename (`{ name }`), delete (`204`)                   |
| `PUT /library/lists/:id/books/:bookId`        | add a book at the end (adding it again changes nothing)     |
| `DELETE /library/lists/:id/books/:bookId`     | take a book off the list                                    |
| `PUT /library/lists/:id/order`                | `{ bookIds }`, every book on it in the new order            |

Design choices:

- **Sessions, not JWTs.** Sign-in sets an opaque 256-bit token in the
  `bookverse_session` cookie: `HttpOnly`, `SameSite=Lax`, `Path=/`, 14
  days, and `Secure` when `SESSION_COOKIE_SECURE=true` or
  `NODE_ENV=production`. The database keeps only the token's SHA-256, so
  sign-out and account deletion end a session at once, which a stateless
  JWT cannot do without a deny-list. Responses never contain the token.
- **Passwords** are 12–128 characters, hashed with Argon2id
  (`@node-rs/argon2`, OWASP minimum parameters; prebuilt binaries, no
  install script). Emails are trimmed and lower-cased, and compared
  exactly (`utf8mb4_bin`), so another spelling (an accent, a zero-width
  character) is another email, not a way around the sign-in limit. A wrong password
  and an unknown email get the same `401` message and take the same time.
  After five wrong passwords for one email within 15 minutes, sign-in for
  that email answers `429` until the window ends. Each address may also
  make 60 sign-in attempts in 15 minutes, successful or not, then gets
  `429` for any email until its window ends; the address is the socket's,
  as the API does not configure "trust proxy". The counters live in the API
  process (one instance); several instances need a shared store.
- **CSRF.** Besides `SameSite=Lax`, every `POST`/`PATCH`/`PUT`/`DELETE`
  under `/auth` and `/library` must send the header `X-BookVerse-CSRF: 1`
  and, if it sends `Origin`, one listed in `CORS_ORIGIN`; otherwise `403`.
  Another site cannot add that header without a CORS preflight, which
  only `CORS_ORIGIN` passes. CORS allows credentials for those origins.
- **Ownership.** A reader can only see or change their own lists. Another
  reader's list answers `404` exactly like an id that does not exist, so
  list ids cannot be probed. An `owner` sent in a body is ignored.
- **Shelves.** Every account has three: Want to read, Reading and
  Finished (`kind` `want-to-read`, `reading`, `finished`; own lists have
  `kind: null`). They are made the first time the lists are read, cannot
  be renamed or deleted (`409`), and hold a book on one of them at a
  time: putting it on a shelf takes it off the other two. A unique
  `(ownerId, kind)` index keeps it to one of each, even under races.
- **Order.** `PUT …/order` must name exactly the books on the list,
  once each; anything else means the client's copy is stale and answers
  `409` with nothing changed. The page moves a book at once and saves in
  the background; if the save fails it goes back to the last order the
  server accepted and says so, and on `409` it reloads the list. Each
  book has Move up and Move down buttons (focus stays with the moved
  book), and a drag handle for pointer users.
- Per-account responses send `Cache-Control: no-store`. Deleting an
  account deletes its sessions and lists; deleting a book takes it off
  every list. Limits: 100 lists per account, 500 books per list (`409`).

### Reading progress, highlights and notes

Signed-in readers' place in each book and their highlights live under
`/reading` (same session cookie, CSRF header and `no-store` as the
library; another reader's items answer `404`).

| Route                                     | Does                                                                |
| ----------------------------------------- | ------------------------------------------------------------------- |
| `GET /reading/books/:bookId/progress`     | `{ progress }`, `null` before the first save                        |
| `PUT /reading/books/:bookId/progress`     | `{ chapter, paragraph, offset, backward? }` → `{ progress, moved }` |
| `GET /reading/books/:bookId/annotations`  | the reader's highlights in reading order                            |
| `POST /reading/books/:bookId/annotations` | `{ clientId, chapter, paragraph, start, end, quote, note? }`        |
| `PATCH /reading/annotations/:id`          | `{ note, version }` → `200`, or `409` with `current`                |
| `DELETE /reading/annotations/:id`         | `204`                                                               |

- **Anchors.** A place is chapter position, paragraph (from 0; chapter
  text splits into paragraphs at blank lines, as the reader renders
  them) and `offset`, thousandths of the way through that paragraph. A
  highlight is a character range in one paragraph plus the exact text it
  covers; the API checks the quote against the chapter (`400` if not),
  so a later edit of the chapter can be detected and the quote found
  again.
- **Progress only moves forward** unless the request says
  `backward: true`. A tab left open on an earlier page cannot undo
  reading done on another device: its save answers `moved: false` with
  the furthest place, and the reader decides whether to jump there or
  make this their place. Saves compare under a row lock, so racing
  devices end on the furthest place.
- **No duplicates.** The device picks `clientId` (a UUID) for each new
  highlight. Sending it again (a retry, an offline replay) returns the
  first one with `200`; the same id for a different span is `409`.
- **Concurrent edits.** Each highlight has a `version`. An edit must send
  the version it started from; if another device saved first, the answer
  is `409` with the current highlight and nothing changes.
- Deleting a book or an account deletes its progress and highlights;
  migration 7's `down()` refuses while either table holds rows.

### Server-rendered pages

Discover (`/`), search, author profiles and the book page are rendered by the Next.js
server on every request: the HTML already holds the books, so they show
before any script runs.

- Discover reads `books(first: 12)` with authors from GraphQL. If the API
  is down only the catalogue section says so; the page still renders.
- The book page sets a stable title, description, canonical link
  (`NEXT_PUBLIC_SITE_URL` + `/book/:id`), Open Graph `book` data and
  schema.org `Book` JSON-LD, all derived from the record alone. "Share
  this book" uses the system share sheet, else copies the canonical link.
- Unknown or malformed ids answer HTTP `404` (`noindex`); API failures
  show an error with "Try again". Next 16 renders a page's own
  `notFound()` in the browser, so that 404 body needs JavaScript; an
  address with no route at all is a fully server-rendered 404.
- Covers keep a reserved 2:3 box; the book page's cover is fetched first
  (`fetchpriority=high`), Discover lazy-loads covers past the first row,
  and the layout preconnects to the API origin.
- `/search?q=&author=&from=&to=` is a server-rendered GET form (results
  can be bookmarked; 20 per page with "More results"). With no matches it
  offers links that drop one filter at a time, search each word alone,
  or clear everything, plus a few books to start with. Bad years or an
  impossible range are explained instead of searched.
- `/author/:id` is a server-rendered profile: name, book count, books
  newest first with covers, "Search … books", canonical link, Open Graph
  `profile` and schema.org `Person` data.
- The UI test suite answers the server's requests with
  `packages/e2e/mock-api/server.js`, which shares its fixtures with the
  in-browser mock.

### Search palette (shadcn/ui)

Ctrl+K (⌘K on a Mac), or the "Search books" button in the header, opens a
search dialog from any page. It searches the catalog as you type (GraphQL
`books(filter)`, six results, 200 ms after the last key). The arrow keys
move through the results, Enter opens the highlighted book, and the last option
opens the full `/search` page for the same words. Escape closes the dialog and
puts focus back on the button.

- **Components:** shadcn/ui's Dialog (Radix) and Command (cmdk), added under
  `apps/frontend/src/components/ui` (`components.json` is the shadcn config).
  Their classes use Forma's Tailwind tokens (`bg-forma-surface-raised`,
  `rounded-card`, …), so Forma stays the only source of colour, radius and
  motion, in both colour schemes.
- **Loading:** the dialog's code (about 30 KB) is its own chunk, fetched on
  first open or as soon as the pointer or keyboard focus reaches the button.
  Pages that never open it don't download it, which keeps them inside the
  Lighthouse script budget (`npm run perf -w e2e`). Anything typed before
  the chunk arrives goes into a stand-in field and is carried over.
- **Tests:** component tests (`SearchCommand.test.tsx`), the full-stack
  `search-palette.spec.ts` (real API, axe in both schemes, typing while the
  chunk is held back), and visual snapshots of the open palette at 390 and
  1440 px in light and dark.

### Reader

Chapter pages (`/book/:id/chapter/:position`) have a "Reading settings"
panel: font (serif or sans-serif), text size, line spacing, page width
and theme (match device, light or dark: Forma's own token sets, so
contrast stays as Forma tested it). Choices are kept in this browser's
`localStorage` (`bookverse.reader.v1`); anything stored that is not one
of the offered options reads as the default, so storage never reaches
the CSS. Escape closes the panel and returns focus to its button.

The reader keeps its place when text reflows. It notes which paragraph
crosses the line under its toolbar and how far into it (a fraction of
the paragraph's height), and after any reflow (a setting, a narrower
window, zoom, a font loading) a `ResizeObserver` scrolls that spot back
under the toolbar before the next paint. The browser's own scroll
anchoring is off inside the reader so the two do not fight. Paragraphs
carry stable ids (`p1`, `p2`, …).

### Offline reading (installable app)

The production build (`next build && next start`) installs as an app
(manifest, icons, service worker). On a book whose rights allow it
(`offlineAllowed`, set by editors; the sample catalogue allows its first
three titles), "Download for offline reading" keeps the whole book in this
browser. `/downloads` lists downloaded books with their size and the space
used, reads them without a connection (`/downloads/read`), and removes
them. Without a connection, other pages lead to Downloads. Tests:
`E2E_FRONTEND=production npx playwright test --config playwright.fullstack.config.ts offline`
in `packages/e2e` (installability, offline restart in a relaunched
browser profile, a full device, removal).

### Native app (`mobile/`, Expo)

An Expo (SDK 58, Expo Router) app for iOS and Android, outside the npm
workspaces so React Native never touches the web app's dependencies. It
uses the same API and session cookie as the web app, the reader's anchor
rules from the shared workspace package `@bookverse/annotations`
(`packages/annotations`, linked as `file:../packages/annotations`; it never
imports the web app) and Forma's native components
(`mobile/vendor/forma-ui-0.2.0.tgz`).

- **Library and reader** with native stack navigation (system back
  gesture and header back button). Text follows the system text size,
  checked at iOS "accessibility extra large" and Android 1.6×.
- **Your place** is the first paragraph on screen. It is saved on the
  device at once and sent to the API once it settles, so after the app
  is closed (or killed) "Continue reading" opens the same chapter and
  paragraph.
- **Notes:** tap a paragraph to add one.
- **Offline:** changes made without a connection wait in an outbox on
  the device and are sent when the API can be reached again (every few
  seconds, when the app returns to the front, or with "Sync now").
  - A note is sent with its `clientId`, so sending it again never makes
    a second copy.
  - Progress only moves forward on the API, so a place read further on
    the web is kept; the app then moves to it.

Run it against the demo API:

```bash
npm run demo:api -w apps/backend            # API on :5302
cd mobile && npm ci && npm test             # unit tests (vitest)
EXPO_PUBLIC_BOOKVERSE_API_URL=http://127.0.0.1:5302 npx expo start
```

The Android emulator reaches the host at `10.0.2.2` by default; with
`adb reverse tcp:5302 tcp:5302` the same `127.0.0.1` URL works.

End-to-end flows (Maestro, Expo Go; `ios/` and `android/` differ only in
the app id, the steps are shared in `mobile/maestro/steps/`). The app
talks to the API through `mobile/scripts/api-proxy.mjs`, which the flows
stop to go offline while the API and its throw-away database keep
running. `mobile/scripts/web-reader.mjs` plays the web reader, using
the same account and API:

```bash
node mobile/scripts/api-proxy.mjs 5314 5302 &
EXPO_PUBLIC_BOOKVERSE_API_URL=http://127.0.0.1:5314 npx expo start --port 8093   # in mobile/
export BOOKVERSE_API_URL=http://127.0.0.1:5302
F="maestro test -e APP_URL=exp://127.0.0.1:8093"
node mobile/scripts/web-reader.mjs reset
$F mobile/maestro/ios/3-sign-out.yaml mobile/maestro/ios/0-sign-in.yaml mobile/maestro/ios/1-read.yaml
xcrun simctl terminate booted host.exp.Exponent   # Android: adb shell am force-stop host.exp.exponent
$F mobile/maestro/ios/1b-resume.yaml
# stop the proxy, end the app process, then:
$F mobile/maestro/ios/2a-offline.yaml
node mobile/scripts/web-reader.mjs progress 3 0
node mobile/scripts/web-reader.mjs note 1 0 "Note from the web"
# start the proxy again (the app stays open), then:
$F mobile/maestro/ios/2b-reconnect.yaml
node mobile/scripts/web-reader.mjs show    # chapter 3, each note once
# end the app process, then:
$F mobile/maestro/ios/2c-after-restart.yaml
# upgrade: restart Metro with "version": "1.0.1" in mobile/app.json, end the app process, then:
$F mobile/maestro/ios/4-upgrade.yaml mobile/maestro/ios/3-sign-out.yaml   # and set the version back
```

"Upgrade" is a new JavaScript bundle (1.0.0 → 1.0.1, shown as "Version …" at
the bottom of the library) opening over the session, place and notes 1.0.0
kept, in Expo Go; installing a newer native binary over an older one was not
tried.

Verified on the iOS simulator and the Android emulator only, not on
physical devices.

### Environment variables (names only)

| File                       | Variables                                                                                                                                                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.env` (docker-compose)    | `MYSQL_ROOT_PASSWORD`, `PMA_HOST`, `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`                                                                                                                      |
| `apps/backend/.env`        | `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`, `PORT` (default 3000), `CORS_ORIGIN` (comma-separated, default `http://localhost:3030`), `DB_MIGRATIONS_RUN` (default `true`), `SESSION_COOKIE_SECURE` |
| `apps/frontend/.env.local` | `NEXT_PUBLIC_API_BASE_URL` (default `http://localhost:3000`), `NEXT_PUBLIC_SITE_URL` (canonical links, default `http://localhost:3030`), `API_INTERNAL_BASE_URL` (server-side API calls, default `NEXT_PUBLIC_API_BASE_URL`)         |

Copy the `.env.example` files and fill in your own local values; never commit
real credentials.

## Ideas not done

- [ ] Add Storybook
- [ ] Move reusable frontend to packages/design-system
- [ ] Add typedoc auto documentation creation
- [ ] Integrate Typescript generics for better type safety
- [ ] Share types between frontend and backend using an external package
