# Principal review, December 2026

Verdict: **Approve with nits**, given by the third review round.

This records three internal principal-level reviews of the
`feat/bookverse-platform` branch. It is not an external review. Every commit
named below is in `git log`, and every test path exists in this repository.
[The defect list](../defects.md) states which of these tests were run against the old code first
and failed, and which passed before and after as regression guards.

## The three rounds

All three rounds ran on 2026-12-21. Commit times below are from `git log`
(UTC−8).

| Round | Findings | Fixed in                                                        |
| ----- | -------: | --------------------------------------------------------------- |
| 1     |        9 | `01102e0` to `500f275` (23:16 to 23:34)                         |
| 2     |        8 | `ffbc907` to `ab66e54`, and `9327d57` (23:40 to 23:52)          |
| 3     |   3 nits | `2c1795f` (23:56); the other two on 2026-12-22 (08:01 to 08:21) |

Round 3 reviewed the branch at `ab66e54` and gave the verdict.

[The defect list](../defects.md) calls rounds 1 and 2 the "second round" and the "third round",
because its first table lists three older defects fixed on 2026-12-18
(`4e9bff1`, `9e4e57f`, `eafadbb`). Those older fixes are not part of this
review.

## Severity

The run notes for rounds 1 and 2 record each finding, its fix and its test,
but no severity label. This document does not add one after the fact. The
three findings of round 3 were recorded as nits.

## Round 1

The run report counts 9 findings for this round. The commits in the range
fix the eight listed below. The range also holds a test-only commit,
`9cc36bb` ("cover sign-out with queued changes and offline text in the
store", in `mobile/src/store.test.tsx`). The notes do not name the ninth
finding on its own.

| Finding                                                                                | Severity     | Fixed in  | Test that covers it                                                                                                                                                        |
| -------------------------------------------------------------------------------------- | ------------ | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The phone rebuilt each book without `offlineAllowed`, so it never kept a book offline. | not recorded | `01102e0` | `mobile/src/api.test.ts`: "carries the offline-reading right through to what the store keeps"                                                                              |
| A change the API refused (4xx) vanished without a trace.                               | not recorded | `5954adf` | `mobile/src/model.test.ts`: "changes the API refuses"; `mobile/src/api.test.ts`: "what counts as the API refusing a request"                                               |
| An account change during a sync mixed one account's data into the other.               | not recorded | `466c640` | `mobile/src/store.test.tsx`: "a sync that is running when the account changes", "a book opened while the account changes"                                                  |
| Flooding new emails evicted a locked-out email and cleared its lockout.                | not recorded | `3590af4` | `apps/backend/src/auth/login-throttle.spec.ts`: "keeps a locked email locked while new emails flood the map"                                                               |
| Web downloads stayed after sign-out and after the right was withdrawn.                 | not recorded | `627f37c` | `apps/frontend/src/components/account/AccountProvider.test.tsx`, `apps/frontend/src/components/offline/DownloadsView.test.tsx`, `packages/e2e/tests/unit/offline.test.mts` |
| `GET /book?limit=` accepted any page size.                                             | not recorded | `6059a38` | `apps/backend/src/book/book.controller.spec.ts`: "caps the page size at 100, as the GraphQL catalogue does"                                                                |
| Template leftovers, and the Swagger page served in production.                         | not recorded | `ac381d3` | `apps/backend/src/swagger.spec.ts`                                                                                                                                         |
| The README made claims the code did not support.                                       | not recorded | `fee75f4` | none (documentation)                                                                                                                                                       |

## Round 2

| Finding                                                                                             | Severity     | Fixed in  | Test that covers it                                                                                                                       |
| --------------------------------------------------------------------------------------------------- | ------------ | --------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| The needs-attention container hid each refused change and its Dismiss button from VoiceOver on iOS. | not recorded | `ffbc907` | `mobile/src/SyncStatus.test.tsx`: "reaches every refused change and its Dismiss button with a screen reader"                              |
| A refused note showed only its quote, so Dismiss deleted text the reader had not seen.              | not recorded | `9ba9ede` | `mobile/src/SyncStatus.test.tsx`: "shows the note's own text before Dismiss throws it away"                                               |
| A sync stopped by an account switch was reported as offline.                                        | not recorded | `a7c6896` | `mobile/src/model.test.ts`: "reports a flush stopped by an account change as cancelled, not offline"                                      |
| Any 404 removed a web download, including a 404 from a portal or proxy.                             | not recorded | `abfc9b1` | `apps/frontend/src/lib/offline-rights.test.ts`                                                                                            |
| The offline reader removed a withdrawn copy without saying why.                                     | not recorded | `782d316` | `apps/frontend/src/components/offline/OfflineReader.test.tsx`: "is removed when the reader opens it online, and says why"                 |
| Downloads outlived a session that expired without a sign-out.                                       | not recorded | `41799c8` | `apps/frontend/src/components/account/AccountProvider.test.tsx`: "downloads left by another account"                                      |
| `GET /` answered template text that linked to a local Swagger page.                                 | not recorded | `fb71fb8` | `apps/backend/src/app.controller.spec.ts`, `apps/backend/test/app.e2e-spec.ts`                                                            |
| Flooding new emails filled the login throttle's map, after which every new email got 429.           | not recorded | `e0eb0b5` | `apps/backend/src/auth/login-ip-limit.spec.ts`, `apps/backend/src/auth/auth.service.spec.ts`, `apps/backend/test/login-limit.e2e-spec.ts` |

The README was brought in line with the code in `ab66e54`, and the build
result for that revision was recorded in `9327d57`.

## Round 3: the verdict

Round 3 approved the branch with three nits.

| Nit                                                                                                     | Severity | Fixed in             | Test that covers it                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------- | -------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The per-address sign-in limit counted each IPv6 address on its own, not by its /64.                     | nit      | `2c1795f`            | `apps/backend/src/auth/login-ip-limit.spec.ts`: "counts an IPv6 address by its /64, which one host can usually spend freely", "one /64 shares a single limit, however many addresses it uses" |
| Switching accounts A to B and back to A had no store test, and the old sync could still report offline. | nit      | `18e56be`, `f8f3877` | `mobile/src/store.test.tsx`: "ends idle, not offline, when its request fails after A to B to A", "does not show signed-out when an old session request fails with 401 after A to B to A"      |
| iOS VoiceOver might not announce a refusal that arrived while the screen was open.                      | nit      | `4a6fa26`            | `mobile/src/SyncStatus.test.tsx`: "telling VoiceOver about a new refusal"                                                                                                                     |

The IPv6 nit was fixed the same evening. The other two were open in the run
report of 2026-12-21 and were fixed on 2026-12-22. `f8f3877` covers a related
case: a 401 for a request that account A sent before the switch showed
"signed out" although the new session was fine. Its commit message records
that the new store test failed on the old code.

## What is still open

No finding from the three rounds is open in the code. These limits remain:

- The two mobile accessibility fixes (`ffbc907`, `4a6fa26`) are tested in
  jsdom with stand-ins for the native components. Neither real VoiceOver nor
  a native renderer was used, and no real phone was tested.
- The A to B to A fixes are covered by store tests only, not by a native
  end-to-end flow.
- [docs/limitations.md](../limitations.md) lists the design limits that
  remain, such as login limits that are kept per process.
