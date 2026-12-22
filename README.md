# BookVerse

BookVerse is a reading platform built as an Nx monorepo: a NestJS API, a
Next.js web app and an Expo mobile app. Readers keep their place, highlights
and notes between web and phone, read offline, and download titles that the
rights holder allows to be kept on a device. Editors manage the catalogue.

Three parts were hard, and each was found broken in code review, then fixed
with a test that failed first:

- **The offline queue** lost notes when the API answered 5xx and when a reader
  signed out.
- **Entitlements**: "offline allowed" was a hidden button, not a server check.
- **The login rate limit** was a race: 20 parallel guesses all got through.

No external review of the whole project has been done yet, so this README
makes no review claim. It states what was measured, with the command.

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

| Defect found                                                                                                                                                                                            | Fix                                                                                                                                                                        | Test that guards it                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `flush()` dropped a queued change on any status except "offline" and 401, so a 5xx, 408 or 429 lost it. Signing out replaced saved state with an empty one, outbox included. (commit `4e9bff1`)         | 5xx, 408 and 429 stop the loop and keep everything; only other 4xx drop that one change. Unsent changes are parked under the account id and returned only to that account. | `mobile/src/model.test.ts`: "keeps every change when the API answers 500" (also 502, 503, 408, 429), "keeps unsent changes through sign-out and gives them back to the same account only"                       |
| `GET /book/:id/download` needed no session, so anyone could fetch a permitted title whole. The Expo app kept online-only chapters and kept text after the editor withdrew the right. (commit `9e4e57f`) | A download needs a signed-in reader (401), then the rights check (403). The app keeps text only for titles marked `offlineAllowed` and drops it when the right goes.       | `apps/backend/test/downloads.e2e-spec.ts`: "a download needs a signed-in reader, even for a permitted book"; `mobile/src/model.test.ts`: "drops kept text when an editor withdraws the right or the title goes" |
| The limit of five wrong passwords per email was checked before the Argon2 verify and recorded after it, so parallel requests all passed. (commit `eafadbb`)                                             | `LoginThrottle.begin(email)` checks and counts in one synchronous step, before the first `await`. The map is bounded at 10 000 emails.                                     | `apps/backend/test/auth.e2e-spec.ts`: 20 parallel guesses give 5 times 401 and 15 times 429, and then even the right password is refused                                                                        |

What the rights flag protects: it stops a title being kept on a device
without permission. Reading online stays open.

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
2. If the send fails (no network, 5xx, 408, 429), the change stays queued and
   the app retries every 4 seconds.
3. The API inserts under a unique `(account, clientId)` index and answers a
   replay with the first copy, so a lost answer cannot duplicate a note.
4. Only after a 2xx does the change leave the outbox.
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

Run on 2026-12-22 (UTC), on one Apple-silicon laptop (14 CPUs) with
Node v24.24.0 from `.nvmrc`. The laptop was shared: load average was between
about 6 and 34 during the runs, so read counts, not times. Ports 7301 to 7312
were used for the servers and throw-away databases.

| Check                                     | Command                                        | Result today                                                 |
| ----------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------ |
| Lint, 5 Nx projects                       | `npx nx run-many -t lint --skip-nx-cache`      | passed                                                       |
| ESLint, whole tree                        | `npm run eslint`                               | exit 0                                                       |
| Prettier                                  | `npm run prettier`                             | exit 0                                                       |
| Typecheck, 5 projects + 2 dependent tasks | `npx nx run-many -t typecheck --skip-nx-cache` | passed                                                       |
| Unit: backend (Jest)                      | `npx nx run-many -t test --skip-nx-cache`      | 92 passed, 13 suites                                         |
| Unit: web (Vitest)                        | same                                           | 19 passed, 5 files                                           |
| Unit: Expo app (Vitest)                   | same                                           | 20 passed                                                    |
| Unit: anchor rules (`node --test`)        | same                                           | 6 passed                                                     |
| Unit: e2e package helpers (`node --test`) | same                                           | 19 passed                                                    |
| Project-graph rules                       | `node --test scripts/workspace.test.mjs`       | 8 passed                                                     |
| Build (backend, Next.js)                  | `npx nx run-many -t build --skip-nx-cache`     | passed                                                       |
| Backend end to end (throw-away MySQL)     | `npm run test:e2e` in `apps/backend`           | 158 passed, 20 suites                                        |
| Playwright, mocked API                    | `npm run e2e:ui -w e2e`                        | 149 passed                                                   |
| Playwright, real API, dev server          | `npm run e2e:fullstack -w e2e`                 | 25 passed, 4 skipped (offline specs need a production build) |
| Playwright, real API, production build    | `npm run e2e:fullstack:prod -w e2e`            | 29 passed, 0 skipped                                         |
| Visual regression                         | `npm run e2e:visual -w e2e`                    | 28 passed                                                    |
| Offline sync measurement                  | `npm run measure:sync` in `mobile/`            | 6 passed (table below)                                       |

Not run: the native Maestro flows (they need a simulator and Expo Go) and
the Lighthouse budgets (`npm run perf -w e2e`). Not measured: a real phone, a
real mobile network, battery use, a device offline for days.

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
measured 2026-12-22T06:39Z, Node v24.24.0, load average 9.95 at the start
and 7.71 at the end, 14 CPUs, loopback network.

| Scenario                             | Edits queued | Rounds | Time to drain |  Sending | Waiting for retry | API requests | Faults injected | Stored by API | Lost | Duplicated |
| ------------------------------------ | -----------: | -----: | ------------: | -------: | ----------------: | -----------: | --------------: | ------------: | ---: | ---------: |
| restore, 10 notes                    |           11 |      1 |         59 ms |    59 ms |              0 ms |           11 |               0 |            10 |    0 |          0 |
| restore, 100 notes                   |          101 |      1 |        310 ms |   309 ms |              0 ms |          101 |               0 |           100 |    0 |          0 |
| restore, 500 notes                   |          501 |      1 |      1 019 ms | 1 016 ms |              0 ms |          501 |               0 |           500 |    0 |          0 |
| API answers 503 twice, then recovers |          101 |      3 |      8 438 ms |   436 ms |          8 002 ms |          103 |               2 |           100 |    0 |          0 |
| API answers 503 once after 50 sent   |          101 |      2 |      4 263 ms |   263 ms |          4 000 ms |          102 |               1 |           100 |    0 |          0 |
| 3 answers lost after the API saved   |          101 |      4 |     12 406 ms |   401 ms |         12 004 ms |          104 |               3 |           100 |    0 |          0 |

"Edits queued" counts the reading place with the notes. In every scenario
the place ended on the furthest position and the outbox ended empty with
nothing refused (`placeOk`, `outboxAfter`, `refused` in the JSON).

- With a healthy API, sending took about 2.0 ms per request at 500 edits
  (1 019 ms for 501 requests, derived from the table). One edit is one
  request, in order.
- After a 5xx or a lost answer the wait is the retry interval, not the work:
  8 002 of 8 438 ms, 4 000 of 4 263 ms and 12 004 of 12 406 ms are sleeping.
- The 503 scenarios detect the original bug. With the pre-fix rule restored
  for one run (a 503 counted as a final refusal, by dropping
  `isTransient(status)` from the stop condition in `flush()`), the same command
  failed two scenarios on 2026-12-22: "expected 2 to be +0" and "expected 1
  to be +0" changes refused. The edit was reverted afterwards.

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

- **Login limit is per process.** Counts are in memory, so several instances
  need a shared store. There is no per-IP limit. Five wrong guesses lock the
  owner out for 15 minutes, which anyone can also cause for a known email.
- **Offline rights protect keeping, not reading.** Chapters are served online
  to anyone who can open the catalogue. Web downloads are per browser and not
  tied to the account.
- **One request per edit.** The outbox sends changes in order, one by one.
  Draining is linear, and a 5xx costs a full 4 s retry interval.
- **A cap of 1 000 highlights per account per book.** The capped create
  answers 409, which the outbox treats as a final refusal and reports.
- **The measurement is a loopback test.** No real mobile network, one device,
  one API process.
- **The native end-to-end flows (Maestro) and the Lighthouse budgets were not
  run for this write-up.**
- **Read-only GraphQL.** Writes go through REST. The schema is committed and
  checked against the code, but has no mutations.
- **Visual snapshots are platform-specific.** The images in
  `packages/e2e/tests/visual/__screenshots__` come from one machine; fonts and
  rendering elsewhere can differ.
