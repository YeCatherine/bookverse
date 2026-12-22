/**
 * Offline sync, measured against the real API.
 *
 * Queues N edits (notes plus a reading place) while the network is down,
 * restores it, and runs the app's own loop (store.tsx: flush, apply, retry
 * every RETRY_MS while the outbox is not empty) until the outbox is empty.
 * Then it asks the API what it holds and checks that no edit was lost and
 * none was saved twice.
 *
 *   npm run measure:sync            (in mobile/)
 *
 * What is real: the Nest API, its MySQL 8 (throw-away, fixture data), the
 * session cookie and CSRF header, the app's request code (src/api.ts), and
 * flush / applyFlush / enqueue / readSaved from src/model.ts. What is
 * simulated: the network, by a small HTTP proxy in front of the API that is
 * closed while "offline" and, per scenario, answers 503 or drops an answer
 * after the API has already done the work. The loopback network adds no
 * latency, so the times below are the API's and the outbox's, not a phone's.
 *
 * Ports 6310 (MySQL), 6311 (API) and 6312 (proxy); MEASURE_PORT_BASE moves
 * them. Results go to measurements/offline-sync-results.json.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  applyFlush,
  EMPTY,
  enqueue,
  flush,
  paragraphsOf,
  quoteFor,
  readSaved,
  uuid,
} from '../src/model';
import type { Chapter, NewAnnotation, Op, Place, Saved } from '../src/model';

vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

const BASE = Number(process.env.MEASURE_PORT_BASE ?? 6310);
const MYSQL_PORT = BASE;
const API_PORT = BASE + 1;
const PROXY_PORT = BASE + 2;
const API = `http://127.0.0.1:${API_PORT}`;
/** The app retries every 4 s while changes wait (RETRY_MS in src/store.tsx). */
const RETRY_MS = Number(process.env.OFFLINE_SYNC_RETRY_MS ?? 4000);
const BACKEND = path.resolve(__dirname, '../../apps/backend');
const OUT = path.resolve(
  __dirname,
  '../measurements/offline-sync-results.json'
);

process.env.EXPO_PUBLIC_BOOKVERSE_API_URL = `http://127.0.0.1:${PROXY_PORT}`;

type Fault = 'none' | '503' | 'drop-answer';
type Scenario = {
  name: string;
  edits: number;
  /** Requests 1..before are served; then `count` of them fault; then served. */
  fault: { kind: Fault; after: number; count: number };
};

const SCENARIOS: Scenario[] = [
  {
    name: 'restore-10',
    edits: 10,
    fault: { kind: 'none', after: 0, count: 0 },
  },
  {
    name: 'restore-100',
    edits: 100,
    fault: { kind: 'none', after: 0, count: 0 },
  },
  {
    name: 'restore-500',
    edits: 500,
    fault: { kind: 'none', after: 0, count: 0 },
  },
  {
    name: 'restore-100-api-503-first',
    edits: 100,
    fault: { kind: '503', after: 0, count: 2 },
  },
  {
    name: 'restore-100-api-503-midway',
    edits: 100,
    fault: { kind: '503', after: 50, count: 1 },
  },
  {
    name: 'restore-100-lost-answers',
    edits: 100,
    fault: { kind: 'drop-answer', after: 20, count: 3 },
  },
];

// ---------------------------------------------------------------- harness

let apiProcess: ChildProcess | null = null;
let proxy: http.Server | null = null;
let seen = 0;
let faults = 0;
let fault: Scenario['fault'] = { kind: 'none', after: 0, count: 0 };
const sockets = new Set<import('node:net').Socket>();

/** The session cookie, kept like the phone's HTTP stack keeps it. */
let cookie = '';
const nativeFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const headers = new Headers(init?.headers);
  if (cookie) headers.set('Cookie', cookie);
  const res = await nativeFetch(input, { ...init, headers });
  const set = res.headers.getSetCookie();
  if (set.length > 0) cookie = set.map((c) => c.split(';')[0]).join('; ');
  return res;
}) as typeof fetch;

function handler(req: http.IncomingMessage, res: http.ServerResponse) {
  seen += 1;
  const faulty =
    fault.kind !== 'none' &&
    seen > fault.after &&
    seen <= fault.after + fault.count;
  if (faulty && fault.kind === '503') {
    faults += 1;
    res.writeHead(503, { 'Content-Type': 'application/json' });
    res.end('{"message":"Service Unavailable"}');
    return;
  }
  const upstream = http.request(
    {
      host: '127.0.0.1',
      port: API_PORT,
      method: req.method,
      path: req.url,
      headers: req.headers,
    },
    (up) => {
      if (faulty && fault.kind === 'drop-answer') {
        // The API did the work; the phone never hears about it.
        faults += 1;
        up.resume();
        up.on('end', () => req.socket.destroy());
        return;
      }
      res.writeHead(up.statusCode ?? 502, up.headers);
      up.pipe(res);
    }
  );
  upstream.on('error', () => res.destroy());
  req.pipe(upstream);
}

function networkOn(next: Scenario['fault']): Promise<void> {
  seen = 0;
  faults = 0;
  fault = next;
  proxy = http.createServer(handler);
  proxy.on('connection', (s) => {
    sockets.add(s);
    s.on('close', () => sockets.delete(s));
  });
  return new Promise((resolve) =>
    proxy!.listen(PROXY_PORT, '127.0.0.1', resolve)
  );
}

function networkOff(): Promise<void> {
  const p = proxy;
  proxy = null;
  for (const s of sockets) s.destroy();
  return new Promise((resolve) => (p ? p.close(() => resolve()) : resolve()));
}

async function direct<T>(
  method: string,
  route: string,
  body?: unknown
): Promise<T> {
  const res = await nativeFetch(API + route, {
    method,
    headers: {
      Accept: 'application/json',
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(method === 'GET' ? {} : { 'X-BookVerse-CSRF': '1' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const set = res.headers.getSetCookie();
  if (set.length > 0) cookie = set.map((c) => c.split(';')[0]).join('; ');
  if (!res.ok) throw new Error(`${method} ${route} -> ${res.status}`);
  return (await res.json()) as T;
}

async function waitForApi() {
  const deadline = Date.now() + 200_000;
  while (Date.now() < deadline) {
    if (apiProcess?.exitCode !== null && apiProcess?.exitCode !== undefined)
      throw new Error(`API exited with ${apiProcess.exitCode}`);
    try {
      const res = await nativeFetch(`${API}/book?page=1&limit=1`);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('API did not start in time');
}

// ------------------------------------------------------------ the measure

type Row = {
  scenario: string;
  edits: number;
  fault: string;
  rounds: number;
  drainMs: number;
  activeFlushMs: number;
  waitedForRetryMs: number;
  requestsSeen: number;
  faultsInjected: number;
  queuedBeforeRestore: number;
  storedByApi: number;
  lost: number;
  duplicated: number;
  placeOk: boolean;
  outboxAfter: number;
  refused: number;
};

const rows: Row[] = [];
let book = 0;
let chapters: Chapter[] = [];
let api: typeof import('../src/api');

beforeAll(async () => {
  apiProcess = spawn(
    'npx',
    ['ts-node', 'test/support/serve-with-fixture-db.ts'],
    {
      cwd: BACKEND,
      env: {
        ...process.env,
        PORT: String(API_PORT),
        CORS_ORIGIN: 'http://127.0.0.1:6399',
        TEST_MYSQL_PORT: String(MYSQL_PORT),
        SEED_SAMPLE_CATALOG: 'true',
      },
      stdio: ['ignore', 'ignore', 'inherit'],
      detached: true,
    }
  );
  await waitForApi();
  api = await import('../src/api');

  // A book that has chapters, and their text, so a note can quote it.
  const list = await direct<{ data: { id: number }[] }>(
    'GET',
    '/book?page=1&limit=100'
  );
  for (const { id } of list.data) {
    const summaries = await direct<{ position: number }[]>(
      'GET',
      `/book/${id}/chapters`
    );
    if (summaries.length === 0) continue;
    book = id;
    chapters = [];
    for (const s of summaries)
      chapters.push(
        await direct<Chapter>('GET', `/book/${id}/chapters/${s.position}`)
      );
    break;
  }
  if (!book) throw new Error('the sample catalog has no chapters');
});

afterAll(async () => {
  await networkOff();
  if (apiProcess?.pid) {
    try {
      // The API and its MySQL live in this process group.
      process.kill(-apiProcess.pid, 'SIGTERM');
    } catch {
      /* already gone */
    }
  }
  globalThis.fetch = nativeFetch;
  if (rows.length > 0) {
    const load = os.loadavg();
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(
      OUT,
      JSON.stringify(
        {
          what: 'Offline outbox drain against the real API (see scripts/measure-offline-sync.test.ts)',
          measuredAt: new Date().toISOString(),
          retryMs: RETRY_MS,
          machine: {
            platform: `${os.platform()} ${os.release()} ${os.arch()}`,
            cpus: os.cpus().length,
            node: process.version,
            loadAverageAtEnd: load.map((n) => Number(n.toFixed(2))),
            loadAverageAtStart,
          },
          caveat:
            'Loopback network, one throw-away MySQL; times include whatever else the machine was running (see load).',
          results: rows,
        },
        null,
        2
      ) + '\n'
    );
  }
}, 60_000);

const loadAverageAtStart = os.loadavg().map((n) => Number(n.toFixed(2)));

function makeEdits(n: number): {
  outbox: Op[];
  notes: NewAnnotation[];
  place: Place;
} {
  let outbox: Op[] = [];
  const notes: NewAnnotation[] = [];
  for (let i = 0; i < n; i++) {
    const chapter = chapters[i % chapters.length];
    const paragraphs = paragraphsOf(chapter.body);
    const paragraph = i % paragraphs.length;
    const q = quoteFor(paragraphs[paragraph]);
    if (!q) continue;
    const a: NewAnnotation = {
      clientId: uuid(),
      chapter: chapter.position,
      paragraph,
      ...q,
      note: `offline note ${i + 1}`,
    };
    notes.push(a);
    outbox = enqueue(outbox, {
      id: uuid(),
      kind: 'annotate',
      bookId: book,
      annotation: a,
    });
  }
  const last = chapters[chapters.length - 1];
  const place: Place = { chapter: last.position, paragraph: 1, offset: 500 };
  outbox = enqueue(outbox, {
    id: uuid(),
    kind: 'progress',
    bookId: book,
    place,
  });
  return { outbox, notes, place };
}

describe('offline outbox against the real API', () => {
  for (const scenario of SCENARIOS) {
    it(`${scenario.name}: nothing lost, nothing saved twice`, async () => {
      // A fresh reader per scenario, signed up straight on the API.
      cookie = '';
      const email = `measure-${scenario.name}-${Date.now()}@example.test`;
      const account = await direct<{
        id: number;
        email: string;
        displayName: string;
      }>('POST', '/auth/register', {
        email,
        displayName: 'Measure',
        password: 'measure-offline-sync-1',
      });

      // Offline: edits queue; a sync attempt keeps every one of them.
      await networkOff();
      const { outbox, notes, place } = makeEdits(scenario.edits);
      let saved: Saved = { ...EMPTY, account, outbox };
      const queuedBeforeRestore = saved.outbox.length;
      const tryOffline = await flush(saved.outbox, api.syncApi);
      expect(tryOffline.stopped).toBe('offline');
      saved = applyFlush(saved, tryOffline);
      // The app is closed and reopened while offline: the outbox survives.
      saved = readSaved(JSON.stringify(saved));
      expect(saved.outbox).toHaveLength(queuedBeforeRestore);

      // Network back (with this scenario's fault), then the app's own loop.
      await networkOn(scenario.fault);
      const t0 = performance.now();
      let rounds = 0;
      let active = 0;
      let waited = 0;
      let refused = 0;
      while (saved.outbox.length > 0 && rounds < 50) {
        if (rounds > 0) {
          const w = performance.now();
          await new Promise((r) => setTimeout(r, RETRY_MS));
          waited += performance.now() - w;
        }
        rounds += 1;
        const f = performance.now();
        const result = await flush(saved.outbox, api.syncApi);
        active += performance.now() - f;
        refused += result.refused.length;
        saved = applyFlush(saved, result);
      }
      const drainMs = performance.now() - t0;
      const requestsSeen = seen;
      const faultsInjected = faults;
      await networkOff();

      // What the API actually holds, asked directly.
      const held = await direct<{ clientId: string }[]>(
        'GET',
        `/reading/books/${book}/annotations`
      );
      const heldIds = held.map((a) => a.clientId);
      const want = new Set(notes.map((n) => n.clientId));
      const lost = [...want].filter((id) => !heldIds.includes(id)).length;
      const duplicated = heldIds.length - new Set(heldIds).size;
      const progress = await direct<{ progress: Place | null }>(
        'GET',
        `/reading/books/${book}/progress`
      );
      const placeOk =
        progress.progress?.chapter === place.chapter &&
        progress.progress?.paragraph === place.paragraph &&
        progress.progress?.offset === place.offset;

      rows.push({
        scenario: scenario.name,
        edits: scenario.edits,
        fault:
          scenario.fault.kind === 'none'
            ? 'none'
            : `${scenario.fault.kind} x${scenario.fault.count} after request ${scenario.fault.after}`,
        rounds,
        drainMs: Math.round(drainMs),
        activeFlushMs: Math.round(active),
        waitedForRetryMs: Math.round(waited),
        requestsSeen,
        faultsInjected,
        queuedBeforeRestore,
        storedByApi: heldIds.length,
        lost,
        duplicated,
        placeOk,
        outboxAfter: saved.outbox.length,
        refused,
      });

      expect(refused).toBe(0);
      expect(saved.outbox).toEqual([]);
      expect(lost).toBe(0);
      expect(duplicated).toBe(0);
      expect(heldIds).toHaveLength(notes.length);
      expect(placeOk).toBe(true);
      if (scenario.fault.kind !== 'none') {
        expect(faultsInjected).toBe(scenario.fault.count);
        expect(rounds).toBeGreaterThan(1);
      }
    });
  }
});
