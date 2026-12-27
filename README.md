# BookVerse: read on web and phone, online or offline

BookVerse is a platform for reading books. Readers browse a catalogue, read on
the web or on a phone, and keep their place, highlights and notes in both.
Notes written without a connection are saved on the phone and sent once it is
back, with none lost or doubled. Editors manage the books and decide which
titles may be kept offline.

![Tour of BookVerse: from the home page to the 3D bookcase, a book comes off the shelf, its page opens, then the first chapter](docs/demo/bookverse-tour.gif)

[The same tour as a sharper video](docs/demo/bookverse-tour.mp4)

## Contents

- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Features](#features)
- [Screens](#screens)
- [Results](#results)
- [Run it](#run-it)
- [Docs](#docs)
- [Known limitations](#known-limitations)

## Tech stack

| Part               | Built with                                                                                                      |
| ------------------ | --------------------------------------------------------------------------------------------------------------- |
| Web app (PWA)      | Next.js 16, React 19, TypeScript, Tailwind CSS, three.js for the 3D shelves, a service worker for offline books |
| Phone app          | Expo 58, React Native 0.88, Expo Router, AsyncStorage                                                           |
| API                | NestJS 12, REST, read-only GraphQL (Apollo), Swagger                                                            |
| Data               | MySQL 8, TypeORM migrations                                                                                     |
| Sign-in            | Session cookie with a CSRF header, Argon2 passwords, reader and editor roles                                    |
| Design             | The Forma design system on web and phone                                                                        |
| Monorepo and tests | Nx, Jest, Vitest, Playwright with axe                                                                           |

## Architecture

![Architecture: the Next.js web app and the Expo phone app share the packages/annotations rules and call one NestJS API, which stores everything in MySQL. The web keeps offline books in a service worker cache; the phone keeps chapters and an outbox of unsent changes.](docs/architecture/architecture.png)

<details>
<summary>The same as a diagram in text, with folder names</summary>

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

</details>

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

Why it is built this way, and what each choice costs:
[why this shape](docs/why-this-shape.md).

## Features

- **Catalogue:** books and authors, search by title, author and year, and a
  search palette on **Ctrl+K** or **⌘K**. Covers are drawn by the API from the
  title and author.
- **3D library:** the catalogue as a bookcase drawn with three.js. Pick a book and
  it comes off the shelf. Every book is also a plain link below, so the page works
  with a keyboard, a screen reader or no graphics card. Only this page loads three.js.
- **Reader:** chapters with reading settings, light and dark themes, and a
  place that is kept between web and phone.
- **Highlights and notes:** they mark the same text on web and phone. If a note
  was changed on another device, the reader sees the conflict instead of losing
  text.
- **Reading lists:** reordered by drag or keyboard.
- **Offline reading:** allowed titles can be downloaded on the web and kept on
  the phone. The server checks the right, and a withdrawn title is removed the
  next time the app is online.
- **Offline notes:** changes wait in an outbox and are sent again until the API
  has them. A change the API refuses is shown, not dropped.
- **Editors:** add, edit and delete books and authors.

Sync happens when a book is opened or reloaded; the API does not push changes to
an open page.

## Screens

![The 3D library: a walnut bookcase with one book taken off the shelf](docs/screens/shelves-open.png)

![A book page with its cover on a burgundy panel](docs/screens/book.png)

The web app at phone width, with the sample catalogue and the real API.

| Discover                                                                                       | 3D library                                                                                            | Book                                                                                            | Reader                                                                                  | Search                                                                                  |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| <img src="docs/screens/phone-discover.png" width="150" alt="Discover page on a narrow screen"> | <img src="docs/screens/phone-shelves.png" width="150" alt="The bookcase with three books on a shelf"> | <img src="docs/screens/phone-book.png" width="150" alt="Book page with its cover and chapters"> | <img src="docs/screens/phone-reader.png" width="150" alt="A chapter in the dark theme"> | <img src="docs/screens/phone-search.png" width="150" alt="Search palette with results"> |

## Results

Commands, machines and dates are in [docs/results.md](docs/results.md).

| What                                                    | Result                                                           |
| ------------------------------------------------------- | ---------------------------------------------------------------- |
| 500 notes written offline, then the network returns     | all stored in **1.4 s**, 0 lost, 0 duplicated (loopback network) |
| The API fails or loses answers during a sync            | 100 of 100 notes stored, 0 lost, 0 duplicated                    |
| 20 wrong passwords sent at once                         | 5 checked, 15 refused                                            |
| Unit tests: backend, web, phone                         | **113**, **61** and **50** pass                                  |
| Backend end to end on a real MySQL                      | **167** pass                                                     |
| Browser tests in Chromium: mocked API, real API, visual | **167**, **29** and **28** pass                                  |

The bugs found on the way and the test that guards each fix are in
[docs/defects.md](docs/defects.md).

## Run it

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

## Docs

| You want                                | Read                                                                                     |
| --------------------------------------- | ---------------------------------------------------------------------------------------- |
| Set-up, commands, migrations, API notes | [docs/reference.md](docs/reference.md)                                                   |
| Every measurement and how to repeat it  | [docs/results.md](docs/results.md)                                                       |
| Bugs found, fixes and their tests       | [docs/defects.md](docs/defects.md)                                                       |
| Why it is built this way                | [docs/why-this-shape.md](docs/why-this-shape.md), [docs/decisions.md](docs/decisions.md) |
| The December 2026 review rounds         | [docs/reviews/2026-12-principal-review.md](docs/reviews/2026-12-principal-review.md)     |
| Undoing a release                       | [docs/rollback.md](docs/rollback.md)                                                     |

## Known limitations

- **Not tried on a real phone.** The simulator flows (Maestro), Safari, Firefox
  and the Lighthouse budgets were not run for this version either.
- **Login limits are per process.** They reset on restart and are not shared
  between several API instances.
- **Offline rights protect keeping, not reading.** A device that stays offline
  keeps a withdrawn copy until it connects.
- **One request per edit.** A long outbox drains one change at a time.
- **No outside review yet.** The three review rounds were internal.

The full list with details: [docs/limitations.md](docs/limitations.md).
