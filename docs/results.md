# Measured results

## Checks run for this write-up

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
| Unit: web (Vitest)                        | same                                                                                | 61 passed, 13 files               |
| Unit: Expo app (Vitest)                   | same                                                                                | 50 passed, 5 files                |
| Unit: anchor rules (`node --test`)        | same                                                                                | 6 passed                          |
| Unit: e2e package helpers (`node --test`) | same                                                                                | 21 passed                         |
| Workspace rules                           | `npm run test:workspace`                                                            | 9 passed                          |
| Build (backend, Next.js)                  | `npx nx run-many -t build --skip-nx-cache --output-style=static`                    | 2 of 2 succeeded on this revision |
| Backend end to end (throw-away MySQL)     | `TEST_MYSQL_PORT=7341 FIXTURE_CONTROL_PORT=7342 npm run test:e2e` in `apps/backend` | 167 passed, 21 suites             |
| Offline sync measurement                  | `MEASURE_PORT_BASE=7343 npm run measure:sync` in `mobile/`                          | 6 passed (table below)            |

The Playwright suites pass in Chromium on the production build (run
2026-12-27): 167 with a mocked API (`npm run e2e:ui:prod -w e2e`), 29 with the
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

## Offline sync: queue edits, restore the network, count what arrived

`npm run measure:sync` runs [`mobile/scripts/measure-offline-sync.test.ts`](../mobile/scripts/measure-offline-sync.test.ts).
It starts the real API on a throw-away MySQL, signs up a fresh reader per
scenario and queues N notes plus a reading place with the network down. It
tries one sync (which must keep everything), reloads the saved state as an
app restart would, restores the network through a small proxy, and runs the
app's own loop (`flush`, `applyFlush`, retry every 4 s) until the outbox is
empty. Then it asks the API what it holds. The proxy can answer 503 or drop
an answer after the API has done the work. The script asserts the results,
so it fails if anything is lost or saved twice.

Raw results, committed:
[`mobile/measurements/offline-sync-results.json`](../mobile/measurements/offline-sync-results.json),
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
