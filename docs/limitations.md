# Known limitations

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
