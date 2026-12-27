# Why this shape, and not something simpler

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
  instance. _Cost:_ it does not span instances (see [limitations](limitations.md)).
