/**
 * What the native reader keeps on the device and how offline changes reach
 * the API. Pure functions only: the store and the screens call these, and
 * the unit tests drive them with a fake API.
 */
import type { AnchorSpan } from '@bookverse/annotations';

export type { AnchorSpan };

/** A place in a book: paragraph from 0, offset into it in thousandths. */
export type Place = { chapter: number; paragraph: number; offset: number };

export type Account = { id: number; email: string; displayName: string };
export type Book = {
  id: number;
  title: string;
  releaseDate: string | null;
  /** The editor allows keeping this title on a device for offline reading. */
  offlineAllowed?: boolean;
};
export type ChapterSummary = { id: number; position: number; title: string };
export type Chapter = ChapterSummary & { body: string };

export type Annotation = {
  id: number;
  clientId: string;
  chapter: number;
  paragraph: number;
  start: number;
  end: number;
  quote: string;
  note: string | null;
  version: number;
};

export type NewAnnotation = Pick<
  Annotation,
  'clientId' | 'chapter' | 'paragraph' | 'start' | 'end' | 'quote' | 'note'
>;

/** A change made on the device, waiting for the API. */
export type Op =
  | { id: string; kind: 'progress'; bookId: number; place: Place }
  | { id: string; kind: 'annotate'; bookId: number; annotation: NewAnnotation };

export type Saved = {
  version: 1;
  account: Account | null;
  books: Book[];
  chapters: Record<string, ChapterSummary[]>;
  /** Chapter text read on this device, by "<book>:<position>". */
  text: Record<string, Chapter>;
  places: Record<string, Place>;
  annotations: Record<string, Annotation[]>;
  outbox: Op[];
  /**
   * Changes the API refused for good (it will always say no): kept here, not
   * dropped, so the reader can see what was not saved. Dismissed by hand.
   */
  attention: Refused[];
  /**
   * Unsent changes of accounts that signed out, by account id: they wait on
   * the device and go out when that account signs in again.
   */
  parked: Record<string, Parked>;
};

/** A change the API refused, with its answer. */
export type Refused = { id: string; op: Op; status: number; message: string };

export type Parked = Pick<
  Saved,
  'places' | 'annotations' | 'outbox' | 'attention'
>;

export const EMPTY: Saved = {
  version: 1,
  account: null,
  books: [],
  chapters: {},
  text: {},
  places: {},
  annotations: {},
  outbox: [],
  attention: [],
  parked: {},
};

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isPlace = (v: unknown): v is Place =>
  isObject(v) &&
  Number.isInteger(v.chapter) &&
  Number.isInteger(v.paragraph) &&
  Number.isInteger(v.offset);

const isOp = (v: unknown): v is Op =>
  isObject(v) &&
  typeof v.id === 'string' &&
  Number.isInteger(v.bookId) &&
  ((v.kind === 'progress' && isPlace(v.place)) ||
    (v.kind === 'annotate' &&
      isObject(v.annotation) &&
      typeof v.annotation.clientId === 'string'));

const readAttention = (x: unknown): Refused[] =>
  Array.isArray(x)
    ? x.filter(
        (y): y is Refused =>
          isObject(y) &&
          typeof y.id === 'string' &&
          typeof y.status === 'number' &&
          typeof y.message === 'string' &&
          isOp(y.op)
      )
    : [];

/** Reads the stored value; anything unreadable starts empty, a bad entry is dropped. */
export function readSaved(raw: string | null): Saved {
  try {
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (!isObject(v) || v.version !== 1) return EMPTY;
    const record = <T>(x: unknown, ok: (y: unknown) => y is T) =>
      Object.fromEntries(
        Object.entries(isObject(x) ? x : {}).filter(([, y]) => ok(y))
      ) as Record<string, T>;
    return {
      version: 1,
      account:
        isObject(v.account) && typeof v.account.email === 'string'
          ? (v.account as Account)
          : null,
      books: Array.isArray(v.books) ? (v.books as Book[]) : [],
      chapters: record(v.chapters, (y): y is ChapterSummary[] =>
        Array.isArray(y)
      ),
      text: record(
        v.text,
        (y): y is Chapter => isObject(y) && typeof y.body === 'string'
      ),
      places: record(v.places, isPlace),
      annotations: record(v.annotations, (y): y is Annotation[] =>
        Array.isArray(y)
      ),
      outbox: Array.isArray(v.outbox) ? v.outbox.filter(isOp) : [],
      attention: readAttention(v.attention),
      parked: Object.fromEntries(
        Object.entries(
          record(
            v.parked,
            (y): y is Parked =>
              isObject(y) && Array.isArray(y.outbox) && y.outbox.every(isOp)
          )
        ).map(([id, p]) => [
          id,
          { ...p, attention: readAttention(p.attention) },
        ])
      ),
    };
  } catch {
    return EMPTY;
  }
}

/**
 * How the state is stored, as two values. `unsent` holds what exists nowhere
 * else: the changes waiting or refused, and whose they are. `cache` holds what
 * the API can send again. A large cache that cannot be read or written must
 * not take the unsent changes with it.
 */
export function toStored(s: Saved): { unsent: string; cache: string } {
  const { version, account, outbox, attention, parked, ...rest } = s;
  return {
    unsent: JSON.stringify({ version, account, outbox, attention, parked }),
    cache: JSON.stringify({ version, accountId: account?.id ?? null, ...rest }),
  };
}

/**
 * Reads the two values back. Without `unsent`, `cache` is what an earlier
 * version wrote: everything in one value. A cache left by another account (its
 * write failed or never happened) is not used.
 */
export function fromStored(unsent: string | null, cache: string | null): Saved {
  if (unsent === null) return readSaved(cache);
  const changes = readSaved(unsent);
  const { books, chapters, text, places, annotations } = readSaved(cache);
  return cacheOwner(cache) === (changes.account?.id ?? null)
    ? { ...changes, books, chapters, text, places, annotations }
    : changes;
}

function cacheOwner(cache: string | null): unknown {
  try {
    return cache ? (JSON.parse(cache) as { accountId?: unknown }).accountId : 0;
  } catch {
    return undefined;
  }
}

/** Chapter text splits into paragraphs at blank lines, as the API and the web reader do. */
export const paragraphsOf = (body: string): string[] => body.split(/\n\s*\n/);

/** -1, 0 or 1: reading order of two places. */
export function comparePlaces(a: Place, b: Place): number {
  return (
    Math.sign(a.chapter - b.chapter) ||
    Math.sign(a.paragraph - b.paragraph) ||
    Math.sign(a.offset - b.offset)
  );
}

export const furthest = (a: Place | undefined, b: Place | undefined) =>
  !a ? b : !b ? a : comparePlaces(a, b) >= 0 ? a : b;

/** The start of a paragraph (up to 80 characters) as the span a note quotes. */
export function quoteFor(
  paragraph: string
): Pick<NewAnnotation, 'start' | 'end' | 'quote'> | null {
  const start = paragraph.search(/\S/);
  if (start < 0) return null;
  let end = Math.min(paragraph.length, start + 80);
  // Never cut a surrogate pair in half.
  if (/[\uD800-\uDBFF]/.test(paragraph.charAt(end - 1))) end -= 1;
  return { start, end, quote: paragraph.slice(start, end) };
}

/** A version 4 UUID: the idempotency key that stops a retried note from being saved twice. */
export function uuid(random: () => number = Math.random): string {
  const hex = Array.from({ length: 32 }, () =>
    Math.floor(random() * 16).toString(16)
  );
  hex[12] = '4';
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const s = hex.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(
    16,
    20
  )}-${s.slice(20)}`;
}

/**
 * Adds a change to the outbox. Only the furthest place per book is kept, as
 * the API does: it never hears of a place dropped here, so opening an earlier
 * chapter offline must not replace it. A note is queued once per clientId.
 */
export function enqueue(outbox: Op[], op: Op): Op[] {
  if (op.kind === 'progress') {
    const queued = outbox.find(
      (o) => o.kind === 'progress' && o.bookId === op.bookId
    );
    if (
      queued?.kind === 'progress' &&
      comparePlaces(queued.place, op.place) >= 0
    )
      return outbox;
    return [...outbox.filter((o) => o !== queued), op];
  }
  if (
    outbox.some(
      (o) =>
        o.kind === 'annotate' &&
        o.annotation.clientId === op.annotation.clientId
    )
  )
    return outbox;
  return [...outbox, op];
}

/** Notes of a book: the API's, then the ones still waiting to be sent. */
export function notesOf(
  saved: Saved,
  bookId: number
): (Annotation | (NewAnnotation & { pending: true }))[] {
  const known = saved.annotations[bookId] ?? [];
  const ids = new Set(known.map((a) => a.clientId));
  const waiting = saved.outbox.flatMap((o) =>
    o.kind === 'annotate' &&
    o.bookId === bookId &&
    !ids.has(o.annotation.clientId)
      ? [{ ...o.annotation, pending: true as const }]
      : []
  );
  return [...known, ...waiting];
}

/** Why a request failed: no connection (keep the change), or the API refused it. */
export class RequestError extends Error {
  /**
   * `fromApi`: the answer has the API's own error shape (a JSON body with
   * statusCode). Only then is a 4xx the API's final word; a 4xx page from a
   * captive portal or proxy is not.
   */
  constructor(
    readonly status: number | 'offline',
    message: string,
    readonly fromApi = false
  ) {
    super(message);
  }
}

export type SyncApi = {
  saveProgress(
    bookId: number,
    place: Place
  ): Promise<{ progress: Place; moved: boolean }>;
  createAnnotation(bookId: number, a: NewAnnotation): Promise<Annotation>;
};

export type FlushResult = {
  /** Ids of the ops that are finished (sent, or refused for good). */
  done: string[];
  /** Where the API says each book is read to: the furthest place, from any device. */
  progress: Record<string, Place>;
  created: Annotation[];
  refused: { op: Op; status: number; message: string }[];
  /**
   * Stopped early: no connection, the session is no longer valid, or the
   * account changed while the flush ran (cancelled: not an outage).
   */
  stopped: 'offline' | 'signed-out' | 'cancelled' | null;
};

/**
 * Signing out keeps this account's unsent changes on the device (parked under
 * its id) and clears everything else, chapter text included.
 */
export function signedOut(s: Saved): Saved {
  const parked = { ...s.parked };
  if (s.account && (s.outbox.length > 0 || s.attention.length > 0)) {
    parked[s.account.id] = {
      places: s.places,
      annotations: s.annotations,
      outbox: s.outbox,
      attention: s.attention,
    };
  }
  return { ...EMPTY, parked };
}

/**
 * The same account keeps its state; another account starts clean (the
 * previous one's unsent changes are parked, never shown or sent as the new
 * one's) and gets back whatever it parked earlier.
 */
export function signedIn(s: Saved, account: Account): Saved {
  if (s.account?.id === account.id) return { ...s, account };
  const base = s.account ? signedOut(s) : { ...EMPTY, parked: s.parked };
  const { [account.id]: mine, ...others } = base.parked;
  return mine
    ? { ...base, ...mine, account, parked: others }
    : { ...base, account };
}

/** Whether chapter text of this book may be kept on the device. */
export const mayKeepOffline = (s: Saved, bookId: number) =>
  s.books.some((b) => b.id === bookId && b.offlineAllowed === true);

/**
 * With a fresh book list: drop kept chapter text of every title whose
 * rights no longer allow offline reading (or that left the catalogue).
 */
export function withBooks(s: Saved, books: Book[]): Saved {
  const allowed = new Set(
    books.filter((b) => b.offlineAllowed === true).map((b) => String(b.id))
  );
  const text = Object.fromEntries(
    Object.entries(s.text).filter(([key]) => allowed.has(key.split(':')[0]))
  );
  return { ...s, books, text };
}

/** A refusal that may succeed later: the server is down, busy or slow. */
export const isTransient = (status: number) =>
  status >= 500 || status === 408 || status === 429;

/**
 * Sends queued changes in order. A connection failure, or a server that is
 * down or busy (5xx, 408, 429), stops and keeps the rest for later; a 401
 * stops too (sign in again, nothing is lost); a 4xx in the API's own error
 * shape (the API will always give it for that change) takes that one change
 * out of the queue and is reported as refused, to be shown to the reader. A
 * 4xx in any other shape (a captive portal, a proxy) is treated as transient.
 */
export async function flush(
  outbox: Op[],
  api: SyncApi,
  /** Asked before each change: false (the account changed) stops the flush. */
  keepGoing: () => boolean = () => true
): Promise<FlushResult> {
  const result: FlushResult = {
    done: [],
    progress: {},
    created: [],
    refused: [],
    stopped: null,
  };
  for (const op of outbox) {
    if (!keepGoing()) {
      result.stopped = 'cancelled';
      return result;
    }
    try {
      if (op.kind === 'progress') {
        const { progress } = await api.saveProgress(op.bookId, op.place);
        result.progress[op.bookId] = {
          chapter: progress.chapter,
          paragraph: progress.paragraph,
          offset: progress.offset,
        };
      } else {
        result.created.push(
          await api.createAnnotation(op.bookId, op.annotation)
        );
      }
      result.done.push(op.id);
    } catch (e) {
      const status = e instanceof RequestError ? e.status : 'offline';
      // A 4xx that is not the API's own answer (a portal, a proxy) may pass.
      const apiAnswer = e instanceof RequestError && e.fromApi;
      if (
        status === 'offline' ||
        status === 401 ||
        isTransient(status) ||
        !apiAnswer
      ) {
        result.stopped = status === 401 ? 'signed-out' : 'offline';
        return result;
      }
      result.refused.push({ op, status, message: (e as Error).message });
      result.done.push(op.id);
    }
  }
  return result;
}

/**
 * Applies a flush to the current state (which may have new changes queued
 * since the flush began): finished ops leave the outbox, the API's place
 * replaces the device's, created notes join the book's list once.
 */
export function applyFlush(saved: Saved, r: FlushResult): Saved {
  const done = new Set(r.done);
  const annotations = { ...saved.annotations };
  for (const a of r.created) {
    const op = saved.outbox.find(
      (o) => o.kind === 'annotate' && o.annotation.clientId === a.clientId
    );
    const bookId = op?.bookId;
    if (bookId === undefined) continue;
    const list = annotations[bookId] ?? [];
    annotations[bookId] = [...list.filter((x) => x.clientId !== a.clientId), a];
  }
  const places = { ...saved.places };
  for (const [bookId, place] of Object.entries(r.progress)) {
    // A newer local place queued during the flush is kept; the API's otherwise.
    const queued = saved.outbox.some(
      (o) =>
        o.kind === 'progress' && String(o.bookId) === bookId && !done.has(o.id)
    );
    if (!queued) places[bookId] = place;
  }
  const known = new Set(saved.attention.map((x) => x.id));
  const refused = r.refused
    .filter((x) => !known.has(x.op.id))
    .map((x) => ({
      id: x.op.id,
      op: x.op,
      status: x.status,
      message: x.message,
    }));
  return {
    ...saved,
    places,
    annotations,
    outbox: saved.outbox.filter((o) => !done.has(o.id)),
    attention: [...saved.attention, ...refused],
  };
}

/**
 * A flush belongs to the account that started it. If that account is still
 * signed in, it is applied as above; if the account changed meanwhile, the
 * result goes to what that account parked (so what was sent is not sent
 * again) and never to the account now signed in.
 */
export function applyFlushFor(
  s: Saved,
  accountId: number,
  r: FlushResult
): Saved {
  if (s.account?.id === accountId) return applyFlush(s, r);
  const parked = s.parked[accountId];
  if (!parked) return s;
  const { places, annotations, outbox, attention } = applyFlush(
    { ...s, ...parked },
    r
  );
  const { [accountId]: _, ...others } = s.parked;
  return {
    ...s,
    parked:
      outbox.length > 0 || attention.length > 0
        ? { ...others, [accountId]: { places, annotations, outbox, attention } }
        : others,
  };
}

/** The reader has seen a refused change: take it off the list. */
export const dismissRefused = (s: Saved, id: string): Saved => ({
  ...s,
  attention: s.attention.filter((x) => x.id !== id),
});

/** A refused change in words, for the status line (no colour needed). */
export function describeRefused(r: Refused, books: Book[]): string {
  const title = books.find((b) => b.id === r.op.bookId)?.title;
  const where = title ? `"${title}"` : `book ${r.op.bookId}`;
  return r.op.kind === 'progress'
    ? `Reading place in ${where} was not saved: ${r.message}`
    : `Note "${r.op.annotation.quote}" in ${where} was not saved: ${r.message}`;
}

/** The text a refused note carried, which Dismiss would otherwise lose. */
export const refusedNote = (r: Refused): string | null =>
  r.op.kind === 'annotate' ? r.op.annotation.note : null;

/** The book's place on this device, or the API's, whichever is further on. */
export function mergePlace(
  local: Place | undefined,
  server: Place | null
): Place | undefined {
  return furthest(local, server ?? undefined);
}

/** "Chapter 2, paragraph 4": a place as people read it (numbers from 1). */
export const describePlace = (p: Place) =>
  `chapter ${p.chapter}, paragraph ${p.paragraph + 1}`;
