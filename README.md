# BookVerse

BookVerse is a reading platform built as an Nx monorepo: a NestJS API, a
Next.js web app and an Expo mobile app. Readers keep their place, highlights
and notes between web and phone, read offline, and download titles that the
rights holder allows to be kept on a device. Editors manage the catalogue.
Sync is by request: each client sends its changes and reads the other's when
it opens or reloads a book. The API pushes nothing to an open page.

Three parts were hard. Each had defects, each fix has a test, and a later
round of review found more problems in the same areas; those are fixed too
(second table below):

- **The offline queue** lost notes when the API answered 5xx and when a reader
  signed out.
- **Entitlements**: "offline allowed" was a hidden button, not a server check.
- **The login rate limit** was a race: 20 parallel guesses all got through.

No external review of the whole project has been done yet. The three
internal principal review rounds of December 2026, their findings and the
verdict are in [docs/reviews/2026-12-principal-review.md](docs/reviews/2026-12-principal-review.md).
This README states what was measured, with the command.

Set-up steps, commands and API notes are in [docs/reference.md](docs/reference.md).
Decision records: [docs/decisions.md](docs/decisions.md). Undoing a release:
[docs/rollback.md](docs/rollback.md).

## The problem

A reader on a train has no signal. They highlight a sentence, write a note,
read three chapters further, close the app. Later the phone is online again.
Everything must reach the server exactly once, without undoing what they
read on their laptop meanwhile. The same reader must not keep a title on a
device when its rights holder has not agreed to offline copies. And nobody
should be able to guess a password by firing many requests at once.

| Defect found                                                                                                                                                                                            | Fix                                                                                                                                                                                                                 | Test that guards it                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `flush()` dropped a queued change on any status except "offline" and 401, so a 5xx, 408 or 429 lost it. Signing out replaced saved state with an empty one, outbox included. (commit `4e9bff1`)         | 5xx, 408 and 429 stop the loop and keep everything. Unsent changes are parked under the account id and returned only to that account. (How a refused 4xx is handled changed later: see the second table.)           | `mobile/src/model.test.ts`: "keeps every change when the API answers 500" (also 502, 503, 408, 429), "keeps unsent changes through sign-out and gives them back to the same account only"                       |
| `GET /book/:id/download` needed no session, so anyone could fetch a permitted title whole. The Expo app kept online-only chapters and kept text after the editor withdrew the right. (commit `9e4e57f`) | A download needs a signed-in reader (401), then the rights check (403). The app keeps text only for titles marked `offlineAllowed` and drops it when the right goes.                                                | `apps/backend/test/downloads.e2e-spec.ts`: "a download needs a signed-in reader, even for a permitted book"; `mobile/src/model.test.ts`: "drops kept text when an editor withdraws the right or the title goes" |
| The limit of five wrong passwords per email was checked before the Argon2 verify and recorded after it, so parallel requests all passed. (commit `eafadbb`)                                             | `LoginThrottle.begin(email)` checks and counts in one synchronous step, before the first `await`. The map is bounded (`MAX_TRACKED` in `login-throttle.ts`; locked emails are never evicted: see the second table). | `apps/backend/test/auth.e2e-spec.ts`: 20 parallel guesses give 5 times 401 and 15 times 429, and then even the right password is refused                                                                        |

Second round, found by a later review of the same code. Each test below was
run against the old code first and failed; the fix made it pass. The commits
are in `git log`.

| Defect found                                                                                                                                  | Fix                                                                                                                                                                                                                           | Test                                                                                                                                                     |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The phone rebuilt each book without `offlineAllowed`, so it never kept a book offline and dropped kept text. (`01102e0`)                      | `listBooks` passes the flag through.                                                                                                                                                                                          | `mobile/src/api.test.ts`: the API's book list through `withBooks` to `mayKeepOffline`                                                                    |
| A change the API refused (4xx) vanished without a trace. (`5954adf`)                                                                          | It goes to a needs-attention list, shown as text with a Dismiss button in the sync status. A 4xx counts as final only when the body has the API's error shape (`statusCode`); any other 4xx (portal, proxy) waits like a 5xx. | `mobile/src/model.test.ts` "changes the API refuses"; `mobile/src/api.test.ts` "what counts as the API refusing a request"                               |
| An account change during a sync mixed data: the old account's answer landed in the new one and its queue was sent as the new one. (`466c640`) | Each sync carries its account id: it stops when the account changes, and its answer goes to what that account parked. Answers to book requests for a former account are ignored.                                              | `mobile/src/store.test.tsx` "a sync that is running when the account changes", "a book opened while the account changes"                                 |
| Flooding new emails evicted a locked-out email and cleared the lockout. (`3590af4`)                                                           | A locked email is never evicted; when every tracked email is locked, a new email gets 429.                                                                                                                                    | `apps/backend/src/auth/login-throttle.spec.ts`: "keeps a locked email locked while new emails flood the map"                                             |
| Web downloads stayed after sign-out and after the right was withdrawn. (`627f37c`)                                                            | Sign-out deletes the downloads cache. Online, the downloads page and the offline reader check the book's `offlineAllowed` and remove a withdrawn copy.                                                                        | `apps/frontend/src/components/account/AccountProvider.test.tsx`, `components/offline/DownloadsView.test.tsx`, `packages/e2e/tests/unit/offline.test.mts` |
| `GET /book?limit=` took any page size. (`6059a38`)                                                                                            | It is capped at 100, like GraphQL.                                                                                                                                                                                            | `apps/backend/src/book/book.controller.spec.ts`: "caps the page size at 100"                                                                             |

What the rights flag protects: it stops a title being kept on a device
without permission. On the phone, chapter text is kept only for titles the
API marks `offlineAllowed`, and dropped on the next book-list refresh after
the right is withdrawn. On the web, downloads are deleted at sign-out and when a
different account signs in or is found at page load, and are checked against
the API whenever the downloads page or the offline reader is opened online.
A copy counts as withdrawn when the flag is off or when the API itself
answers 404 (its error shape); a 404 from a portal or proxy does not remove
it. Reading online stays open.

Third round, from a principal re-review. Each test below was run against the
old code first. The ones that guard a changed behaviour failed and the fix made
them pass. Four checks passed before and after, as regression guards: the heading
test in `SyncStatus.test.tsx`, the "stay when the same account signs in again"
case, the idle assertion added to `store.test.tsx`, and the unit tests of the new
per-address class (it has no old code; the e2e and service tests failed).

| Defect found                                                                                                                            | Fix                                                                                                                              | Test                                                                                                                         |
| --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| The needs-attention container was `accessible`, so on iOS it hid each refused change and its Dismiss button from VoiceOver. (`ffbc907`) | The alert role and live region sit on the heading text only.                                                                     | `mobile/src/SyncStatus.test.tsx` (stand-ins for the native pieces; no native renderer is available without a new dependency) |
| A refused note showed only its quote, and Dismiss deleted its text. (`9ba9ede`)                                                         | The list item also shows the note text.                                                                                          | `mobile/src/SyncStatus.test.tsx` "shows the note's own text"                                                                 |
| A sync stopped by an account switch was reported as offline. (`a7c6896`)                                                                | `flush()` reports `cancelled`; the store treats it as idle.                                                                      | `mobile/src/model.test.ts` "reports a flush stopped by an account change as cancelled"                                       |
| Any 404 removed a web download. (`abfc9b1`)                                                                                             | Only a 404 with the API's error shape counts as withdrawn.                                                                       | `apps/frontend/src/lib/offline-rights.test.ts`                                                                               |
| The offline reader removed a withdrawn copy without saying why. (`782d316`)                                                             | It says the publisher withdrew offline reading.                                                                                  | `apps/frontend/src/components/offline/OfflineReader.test.tsx`                                                                |
| Downloads outlived a session that expired without a sign-out. (`41799c8`)                                                               | The browser remembers the last account id and clears downloads when another account signs in, signs up or is found at page load. | `apps/frontend/src/components/account/AccountProvider.test.tsx`                                                              |
| `GET /` answered template text linking to local Swagger. (`fb71fb8`)                                                                    | It answers `BookVerse API`.                                                                                                      | `apps/backend/src/app.controller.spec.ts`, `test/app.e2e-spec.ts`                                                            |
| Flooding new emails filled the throttle map, and every new email then got 429. (`e0eb0b5`)                                              | A per-address limit of 60 attempts per 15 minutes, and a map of 100 000 emails.                                                  | `apps/backend/src/auth/login-ip-limit.spec.ts`, `auth.service.spec.ts`, `test/login-limit.e2e-spec.ts`                       |

## Architecture

```mermaid
flowchart LR
  WEB["Next.js web (apps/frontend)<br/>catalogue, reader, editor, PWA downloads"]
  MOB["Expo app (mobile/)<br/>reader, notes, outbox"]
  API["NestJS API (apps/backend)<br/>REST + read-only GraphQL<br/>session cookie + CSRF, roles"]
  DB[("MySQL 8<br/>TypeORM migrations")]
  LIB["packages/annotations<br/>shared anchor rules"]
  WEB -->|cookie| API
  MOB -->|"queued writes, retried"| API
  API --> DB
  WEB -.-> LIB
  MOB -.-> LIB
```

The write path that matters most is the phone's outbox. Every change is
written to the device first and sent later:

1. The reader highlights and writes a note. The device stores it with a
   client-chosen UUID at once.
2. If the send fails (no network, 5xx, 408, 429, or a 4xx that does not have
   the API's error shape), the change stays queued and the app retries every
   4 seconds.
3. The API inserts under a unique `(account, clientId)` index and answers a
   replay with the first copy, so a lost answer cannot duplicate a note.
4. A change leaves the outbox after a 2xx, or when the API refuses it in its
   own error shape. A refused change is not lost: it stays in a "needs
   attention" list, shown as text in the sync status (for a note, its own
   text too), until the reader dismisses it.
5. Reading place goes the same way. The API keeps the furthest place and
   tells a device that was behind where it is.

| Part                   | Owns                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------- |
| `apps/backend`         | accounts, sessions, roles, catalogue, reading progress and notes, download rights, migrations     |
| `apps/frontend`        | server-rendered catalogue and reader, editor forms, offline downloads (service worker)            |
| `mobile/`              | the Expo reader; `src/model.ts` holds the sync rules as pure functions, `src/store.tsx` runs them |
| `packages/annotations` | anchor rules both clients share, so a highlight means the same text on web and phone              |
| `packages/e2e`         | Playwright suites: mocked API, real API, visual regression, Lighthouse budgets                    |

The Nx project graph and the import rules between apps are in
[docs/reference.md](docs/reference.md#monorepo-nx).

## Why this shape, and not something simpler

Each choice names what it costs.

- **An outbox with a client-chosen id, not "retry the request".** A plain
  retry duplicates a note when the answer is lost after the server saved it.
  _Cost:_ a unique index, and one request per edit with no batching.
- **Sync rules as pure functions** (`flush`, `applyFlush`, `enqueue`,
  `signedOut`, `signedIn`). The three offline bugs were state decisions,
  not UI, so unit tests run in milliseconds and the measurement script reuses
  the app's real code. _Cost:_ a split between rules and the store that runs
  them.
- **"Furthest place wins" on the server, not timestamps.** Phone and laptop
  clocks disagree. The API compares places under a row lock. _Cost:_ a reader
  cannot move their place backwards by reading an earlier chapter.
- **Versioned notes, no merge engine.** An edit sends the version it started
  from; a concurrent change is a 409 with the current copy. _Cost:_ the
  loser of a race must redo the edit by hand. A CRDT would cost more than
  the conflicts it removes.
- **A session cookie with a CSRF header, not a token in storage.** Page
  scripts cannot read an httpOnly cookie. _Cost:_ every write needs the
  header.
- **Real MySQL in the tests, not a mock.** The login race and the
  duplicate-note replay only exist with a real database and real concurrency.
  _Cost:_ a throw-away MySQL 8 per suite and a slower run.
- **An in-process login limit, not Redis.** No new moving part for one
  instance. _Cost:_ it does not span instances (see limitations).

## Measured results

### Checks run for this write-up

Run on 2026-12-27 on an Apple M1 laptop (8 CPUs) with Node v24.24.0 from
`.nvmrc`. The offline sync measurement is from 2026-12-22, on another
Apple-silicon laptop (14 CPUs). That one was shared: the 1-minute load average
was 9.96 at the start and 8.01 at the end (the `machine` block of the
measurement JSON; not recorded for the other runs), so read counts, not times.
Ports 7341 to 7344 were used for the servers and throw-away databases.

| Check                                     | Command                                                                             | Result                            |
| ----------------------------------------- | ----------------------------------------------------------------------------------- | --------------------------------- |
| Lint, 5 Nx projects                       | `npx nx run-many -t lint --skip-nx-cache`                                           | 5 of 5 succeeded                  |
| ESLint, whole tree                        | `npm run eslint`                                                                    | exit 0                            |
| Prettier                                  | `npm run prettier`                                                                  | exit 0                            |
| Typecheck, 5 projects + 2 dependent tasks | `npx nx run-many -t typecheck --skip-nx-cache`                                      | 7 of 7 succeeded                  |
| Unit: backend (Jest)                      | `npx nx run-many -t test --skip-nx-cache --output-style=static`                     | 113 passed, 17 suites             |
| Unit: web (Vitest)                        | same                                                                                | 54 passed, 12 files               |
| Unit: Expo app (Vitest)                   | same                                                                                | 50 passed, 5 files                |
| Unit: anchor rules (`node --test`)        | same                                                                                | 6 passed                          |
| Unit: e2e package helpers (`node --test`) | same                                                                                | 21 passed                         |
| Workspace rules                           | `npm run test:workspace`                                                            | 9 passed                          |
| Build (backend, Next.js)                  | `npx nx run-many -t build --skip-nx-cache --output-style=static`                    | 2 of 2 succeeded on this revision |
| Backend end to end (throw-away MySQL)     | `TEST_MYSQL_PORT=7341 FIXTURE_CONTROL_PORT=7342 npm run test:e2e` in `apps/backend` | 167 passed, 21 suites             |
| Offline sync measurement                  | `MEASURE_PORT_BASE=7343 npm run measure:sync` in `mobile/`                          | 6 passed (table below)            |

The Playwright suites pass in Chromium on the production build (run
2026-12-27): 149 with a mocked API (`npm run e2e:ui:prod -w e2e`), 29 with the
real API and a throw-away MySQL (`npm run e2e:fullstack:prod -w e2e`) and 28
visual regression checks (`npm run e2e:visual -w e2e`).

Not run for this revision, so no number is given: the WebKit and Firefox matrix
(`playwright.matrix.config.ts`), the native Maestro flows (they need a simulator and Expo Go) and the
Lighthouse budgets (`npm run perf -w e2e`). Not measured: a real phone, a real
mobile network, battery use, a device offline for days. The screens of the
Expo app are not rendered by a native renderer in any test here. `SyncStatus`
is rendered in jsdom with stand-ins for the native pieces, which models how iOS
exposes accessible elements; the real components, and VoiceOver itself, were not
tried. The store behind the screens is tested.

### Offline sync: queue edits, restore the network, count what arrived

`npm run measure:sync` runs [`mobile/scripts/measure-offline-sync.test.ts`](mobile/scripts/measure-offline-sync.test.ts).
It starts the real API on a throw-away MySQL, signs up a fresh reader per
scenario and queues N notes plus a reading place with the network down. It
tries one sync (which must keep everything), reloads the saved state as an
app restart would, restores the network through a small proxy, and runs the
app's own loop (`flush`, `applyFlush`, retry every 4 s) until the outbox is
empty. Then it asks the API what it holds. The proxy can answer 503 or drop
an answer after the API has done the work. The script asserts the results,
so it fails if anything is lost or saved twice.

Raw results, committed:
[`mobile/measurements/offline-sync-results.json`](mobile/measurements/offline-sync-results.json),
measured 2026-12-22T07:51Z, Node v24.24.0, 1-minute load average 9.96 at
the start and 8.01 at the end, 14 CPUs, loopback network.

| Scenario                             | Edits queued | Rounds | Time to drain |  Sending | Waiting for retry | API requests | Faults injected | Stored by API | Lost | Duplicated |
| ------------------------------------ | -----------: | -----: | ------------: | -------: | ----------------: | -----------: | --------------: | ------------: | ---: | ---------: |
| restore, 10 notes                    |           11 |      1 |         55 ms |    55 ms |              0 ms |           11 |               0 |            10 |    0 |          0 |
| restore, 100 notes                   |          101 |      1 |        350 ms |   349 ms |              0 ms |          101 |               0 |           100 |    0 |          0 |
| restore, 500 notes                   |          501 |      1 |      1 359 ms | 1 355 ms |              0 ms |          501 |               0 |           500 |    0 |          0 |
| API answers 503 twice, then recovers |          101 |      3 |      8 392 ms |   389 ms |          8 003 ms |          103 |               2 |           100 |    0 |          0 |
| API answers 503 once after 50 sent   |          101 |      2 |      4 386 ms |   387 ms |          3 999 ms |          102 |               1 |           100 |    0 |          0 |
| 3 answers lost after the API saved   |          101 |      4 |     12 437 ms |   432 ms |         12 005 ms |          104 |               3 |           100 |    0 |          0 |

"Edits queued" counts the reading place with the notes. In every scenario
the place ended on the furthest position and the outbox ended empty with
nothing refused (`placeOk`, `outboxAfter`, `refused` in the JSON).

- With a healthy API, sending took about 2.7 ms per request at 500 edits
  (1 355 ms for 501 requests, derived from the table).
  One edit is one request, in order.
- After a 5xx or a lost answer the wait is the retry interval, not the work:
  8 003 of 8 392 ms, 3 999 of 4 386 ms and 12 005 of 12 437 ms are sleeping.
- The 503 scenarios detect the original bug. With the pre-fix rule restored
  for one run (a 503 counted as a final refusal: the stop condition in
  `flush()` reduced to "offline" or 401), the same command failed two
  scenarios on 2026-12-22: "expected 2 to be +0" and "expected 1 to be +0"
  changes refused. The edit was reverted afterwards. The proxy's 503 body
  has no `statusCode`, so since the refusal fix it would also count as
  transient by the error-shape rule alone.

## How to run

Needs Node from `.nvmrc` (24.24.0). No Docker: the demo and the test suites
start a throw-away MySQL. The server binary is downloaded once into the OS
temp directory the first time, so the first run needs network.

```bash
nvm install && nvm use
HUSKY=0 npm ci
(cd mobile && npm ci)

# the demo: real API, sample catalogue, production web build
npm run demo:api -w apps/backend    # terminal 1, API on :5302
npm run demo -w apps/frontend       # terminal 2, web on :5301
# sign in as reader@example.test or editor@example.test; demo password: bookverse-demo

# the checks
npm run lint && npm run typecheck && npm test && npm run build
npm run test:e2e -w apps/backend    # backend suite on a throw-away MySQL
npm run e2e -w e2e                  # Playwright: mocked-API and full-stack suites
npm run e2e:visual -w e2e           # visual regression on the production build

# the offline-sync measurement (rewrites mobile/measurements/offline-sync-results.json)
(cd mobile && npm run measure:sync)
```

Ports are configurable: `FRONTEND_PORT`, `API_PORT`, `TEST_MYSQL_PORT`,
`FIXTURE_CONTROL_PORT`, and `MEASURE_PORT_BASE` for the measurement. More
commands, migrations and the API notes: [docs/reference.md](docs/reference.md).

## Known limitations

- **Login limits are per process.** Counts are in memory, so they reset on
  restart and several instances would each keep their own; that needs a
  shared store. Two limits apply to `POST /auth/login`. Per email: five wrong
  guesses lock the owner out for 15 minutes, which anyone can also cause for
  a known email. Per address: 60 attempts per fixed 15-minute window, successful or not
  (`login-ip-limit.ts`), checked first; an IPv6 address counts by its /64
  (one host is usually given a whole /64) and an IPv4-mapped address as IPv4.
  A fixed window lets up to about 120 attempts through around its boundary. A
  request whose address is unknown (the socket already closed) shares one
  bucket with every such request. The address is the socket's: the app
  does not configure "trust proxy", so a forwarded header is never believed.
  Behind a reverse proxy every client would share the proxy's address and one
  limit of 60, and so would everyone on one shared network (an office or a
  school behind one NAT); trust proxy has to be configured before such a
  deployment. Up to 100 000 emails and 100 000 addresses are tracked.
  Entry sizes, from `node --expose-gc scripts/measure-throttle-entry-bytes.mjs`
  (Node 24.24.0): 452.7 bytes for an email of 254 characters (the longest the
  API accepts), 212.7 for one of 30 characters, 180.7 for an IPv6 address. At
  the worst case that is about 45 MB for the emails and about 18 MB for the
  addresses (arithmetic from those sizes, not a measurement of the running
  API). A locked email is never evicted. One address can add at most 60 new
  emails per window, so filling the email map takes at least 1 667 addresses (IPv4) or /64s
  in one window (100 000 / 60, from the constants), and locking all of it,
  at five failures each, 8 334. Below that, one address cannot make other
  people's sign-in fail. A botnet of that size could still do it: counts of
  emails not yet locked can be evicted under such a flood, and if every
  tracked email were locked, a new email would get 429 until the first lock
  ends. When the address map is full its oldest entries are dropped, which
  resets their counts. Not measured: how the limits behave with several
  instances, or under a real flood from many addresses.
- **Offline rights protect keeping, not reading.** Chapters are served online
  to anyone who can open the catalogue. Web downloads are stored per
  browser; they are deleted when the reader signs out through the app, and
  when a different account signs in or is found at page load. If a session
  expires and nobody signs in again, the downloads stay and the downloads page
  (which needs no sign-in) can still open them. The first account seen on a
  browser is not compared with anyone, so downloads made before this check
  existed are kept for it. The web re-checks rights only when the downloads
  page or the offline reader is opened with a connection (it reads the book's
  `offlineAllowed` flag, not a full re-download), so a device that stays
  offline keeps a withdrawn copy. The phone drops text of a withdrawn title
  on its next successful book-list refresh.
- **One request per edit.** The outbox sends changes in order, one by one.
  Draining is linear, and a 5xx costs a full 4 s retry interval.
- **A cap of 1 000 highlights per account per book.** The capped create
  answers 409, which the outbox treats as a final refusal: the note moves to
  the needs-attention list and can only be dismissed, not retried or edited.
- **A sync in flight when the account changes is not cancelled.** The phone
  stops sending the rest and keeps the answer with the account that started
  it, but a request already on the wire may have reached the API under the
  old session.
- **The Swagger page is off in production only.** In other environments it
  is served at `/api`. The root `GET /` answers the plain text
  `BookVerse API` everywhere and links to nothing.
- **The measurement is a loopback test.** No real mobile network, one device,
  one API process.
- **The native end-to-end flows (Maestro), the WebKit and Firefox matrix and
  the Lighthouse budgets were not run for this write-up.**
- **Read-only GraphQL.** Writes go through REST. The schema is committed and
  checked against the code, but has no mutations.
- **Visual snapshots are platform-specific.** The images in
  `packages/e2e/tests/visual/__screenshots__` come from one machine; fonts and
  rendering elsewhere can differ.
