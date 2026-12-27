import { describe, expect, it } from 'vitest';
import {
  applyFlush,
  describeRefused,
  dismissRefused,
  comparePlaces,
  EMPTY,
  enqueue,
  flush,
  mergePlace,
  notesOf,
  paragraphsOf,
  quoteFor,
  readSaved,
  RequestError,
  uuid,
  mayKeepOffline,
  signedIn,
  signedOut,
  withBooks,
} from './model';
import type {
  Annotation,
  NewAnnotation,
  Op,
  Place,
  Saved,
  SyncApi,
} from './model';

const at = (chapter: number, paragraph: number, offset = 0): Place => ({
  chapter,
  paragraph,
  offset,
});

/**
 * The API's rules, in memory: progress only moves forward (the furthest
 * place wins), a note is created once per clientId. `down` makes every
 * request fail as if there were no connection; `lose` drops the answer to
 * the next request after the API has done the work (a lost response).
 */
function fakeApi() {
  const s = {
    down: false,
    lose: 0,
    progress: new Map<number, Place>(),
    notes: [] as (Annotation & { bookId: number })[],
    calls: 0,
  };
  const answer = <T>(value: T): T => {
    if (s.lose > 0) {
      s.lose -= 1;
      throw new RequestError('offline', 'lost');
    }
    return value;
  };
  const api: SyncApi = {
    async saveProgress(bookId, place) {
      s.calls += 1;
      if (s.down) throw new RequestError('offline', 'down');
      const was = s.progress.get(bookId);
      const moved = !was || comparePlaces(place, was) > 0;
      if (moved) s.progress.set(bookId, place);
      return answer({ progress: s.progress.get(bookId)!, moved });
    },
    async createAnnotation(bookId, a: NewAnnotation) {
      s.calls += 1;
      if (s.down) throw new RequestError('offline', 'down');
      let found = s.notes.find((n) => n.clientId === a.clientId);
      if (!found) {
        found = { ...a, id: s.notes.length + 1, version: 1, bookId };
        s.notes.push(found);
      }
      const { bookId: _, ...annotation } = found;
      return answer(annotation);
    },
  };
  return { s, api };
}

const note = (clientId: string, text: string): NewAnnotation => ({
  clientId,
  chapter: 2,
  paragraph: 3,
  start: 0,
  end: 5,
  quote: 'Hello',
  note: text,
});

const withOutbox = (outbox: Op[]): Saved => ({ ...EMPTY, outbox });

async function syncUntilDone(
  saved: Saved,
  api: SyncApi,
  rounds = 5
): Promise<Saved> {
  let s = saved;
  for (let i = 0; i < rounds && s.outbox.length > 0; i++)
    s = applyFlush(s, await flush(s.outbox, api));
  return s;
}

describe('the outbox', () => {
  it('keeps only the latest place per book, and a note once', () => {
    let o: Op[] = [];
    o = enqueue(o, { id: 'a', kind: 'progress', bookId: 1, place: at(1, 2) });
    o = enqueue(o, {
      id: 'b',
      kind: 'annotate',
      bookId: 1,
      annotation: note('n1', 'x'),
    });
    o = enqueue(o, { id: 'c', kind: 'progress', bookId: 1, place: at(1, 5) });
    o = enqueue(o, {
      id: 'd',
      kind: 'annotate',
      bookId: 1,
      annotation: note('n1', 'x'),
    });
    o = enqueue(o, { id: 'e', kind: 'progress', bookId: 2, place: at(3, 0) });
    expect(o.map((x) => x.id)).toEqual(['b', 'c', 'e']);
  });

  it('keeps the furthest place when an earlier chapter is opened offline', async () => {
    let o: Op[] = [];
    o = enqueue(o, { id: 'a', kind: 'progress', bookId: 1, place: at(4, 7) });
    o = enqueue(o, { id: 'b', kind: 'progress', bookId: 1, place: at(1, 0) });
    o = enqueue(o, { id: 'c', kind: 'progress', bookId: 2, place: at(1, 0) });
    const { s, api } = fakeApi();
    await flush(o, api);
    expect(s.progress.get(1)).toEqual(at(4, 7));
    expect(s.progress.get(2)).toEqual(at(1, 0));
  });
});

describe('reconciling offline changes with the web', () => {
  it('keeps the place read further on the web, and the note made offline', async () => {
    const { s, api } = fakeApi();
    s.down = true;
    let saved = withOutbox([]);
    saved = {
      ...saved,
      outbox: enqueue(saved.outbox, {
        id: 'p',
        kind: 'progress',
        bookId: 1,
        place: at(2, 3),
      }),
    };
    saved = {
      ...saved,
      outbox: enqueue(saved.outbox, {
        id: 'n',
        kind: 'annotate',
        bookId: 1,
        annotation: note(
          '11111111-1111-4111-8111-111111111111',
          'Offline note'
        ),
      }),
    };

    // Offline: nothing is lost, nothing is sent twice.
    const offline = await flush(saved.outbox, api);
    expect(offline.stopped).toBe('offline');
    saved = applyFlush(saved, offline);
    expect(saved.outbox).toHaveLength(2);

    // Meanwhile the web read on to chapter 3.
    s.progress.set(1, at(3, 0));
    s.down = false;
    saved = await syncUntilDone(saved, api);

    expect(saved.outbox).toEqual([]);
    expect(saved.places[1]).toEqual(at(3, 0));
    expect(s.progress.get(1)).toEqual(at(3, 0));
    expect(s.notes.map((n) => n.note)).toEqual(['Offline note']);
    expect(notesOf(saved, 1).map((n) => n.note)).toEqual(['Offline note']);
  });

  it('moves the API forward when the device read further', async () => {
    const { s, api } = fakeApi();
    s.progress.set(1, at(1, 4));
    const saved = await syncUntilDone(
      withOutbox([{ id: 'p', kind: 'progress', bookId: 1, place: at(2, 7) }]),
      api
    );
    expect(s.progress.get(1)).toEqual(at(2, 7));
    expect(saved.places[1]).toEqual(at(2, 7));
  });

  it('does not duplicate a note whose answer was lost and is sent again', async () => {
    const { s, api } = fakeApi();
    s.lose = 1;
    const saved = await syncUntilDone(
      withOutbox([
        {
          id: 'n',
          kind: 'annotate',
          bookId: 1,
          annotation: note('22222222-2222-4222-8222-222222222222', 'Once'),
        },
      ]),
      api
    );
    expect(s.calls).toBe(2);
    expect(s.notes).toHaveLength(1);
    expect(saved.outbox).toEqual([]);
    expect(saved.annotations[1].map((a) => a.note)).toEqual(['Once']);
  });

  it('keeps a change made while a sync was running', async () => {
    const { api } = fakeApi();
    const first: Op = {
      id: 'p1',
      kind: 'progress',
      bookId: 1,
      place: at(1, 1),
    };
    let saved = withOutbox([first]);
    const result = await flush(saved.outbox, api);
    // The reader moved on before the answer arrived.
    saved = {
      ...saved,
      places: { 1: at(1, 9) },
      outbox: enqueue(saved.outbox, {
        id: 'p2',
        kind: 'progress',
        bookId: 1,
        place: at(1, 9),
      }),
    };
    saved = applyFlush(saved, result);
    expect(saved.outbox.map((o) => o.id)).toEqual(['p2']);
    expect(saved.places[1]).toEqual(at(1, 9));
  });

  it('stops on 401 without losing anything, and drops a change the API refuses', async () => {
    const refused: SyncApi = {
      saveProgress: async () => {
        throw new RequestError(400, 'chapter does not exist', true);
      },
      createAnnotation: async () => {
        throw new RequestError(401, 'signed out');
      },
    };
    const saved = withOutbox([
      { id: 'p', kind: 'progress', bookId: 1, place: at(99, 0) },
      {
        id: 'n',
        kind: 'annotate',
        bookId: 1,
        annotation: note('33333333-3333-4333-8333-333333333333', 'kept'),
      },
    ]);
    const r = await flush(saved.outbox, refused);
    expect(r.refused.map((x) => x.status)).toEqual([400]);
    expect(r.stopped).toBe('signed-out');
    expect(applyFlush(saved, r).outbox.map((o) => o.id)).toEqual(['n']);
  });
});

describe('changes the API refuses', () => {
  const queued = withOutbox([
    { id: 'p', kind: 'progress', bookId: 1, place: at(99, 0) },
    {
      id: 'n',
      kind: 'annotate',
      bookId: 1,
      annotation: note('55555555-5555-4555-8555-555555555555', 'too long'),
    },
  ]);
  const refusing = (error: RequestError): SyncApi => ({
    saveProgress: async () => {
      throw error;
    },
    createAnnotation: async () => {
      throw error;
    },
  });

  it('keeps a refused change in a needs-attention list instead of losing it', async () => {
    const r = await flush(
      queued.outbox,
      refusing(new RequestError(400, 'chapter does not exist', true))
    );
    const next = applyFlush(queued, r);
    expect(next.outbox).toEqual([]);
    expect(next.attention.map((x) => [x.id, x.status, x.message])).toEqual([
      ['p', 400, 'chapter does not exist'],
      ['n', 400, 'chapter does not exist'],
    ]);
    // Applying the same answer twice does not list a change twice.
    expect(applyFlush(next, r).attention).toHaveLength(2);
  });

  it('treats a 4xx without the API error shape as transient (portal, proxy)', async () => {
    const r = await flush(
      queued.outbox,
      refusing(new RequestError(403, 'Sign in to the Wi-Fi network'))
    );
    expect(r.refused).toEqual([]);
    expect(r.stopped).toBe('offline');
    const next = applyFlush(queued, r);
    expect(next.outbox.map((o) => o.id)).toEqual(['p', 'n']);
    expect(next.attention).toEqual([]);
  });

  it('describes a refusal in words and lets the reader dismiss it', async () => {
    const r = await flush(
      queued.outbox,
      refusing(new RequestError(422, 'quote does not match', true))
    );
    const next = applyFlush(
      {
        ...queued,
        books: [{ id: 1, title: 'Moby', releaseDate: null }],
      },
      r
    );
    expect(describeRefused(next.attention[0], next.books)).toBe(
      'Reading place in "Moby" was not saved: quote does not match'
    );
    expect(describeRefused(next.attention[1], next.books)).toBe(
      'Note "Hello" in "Moby" was not saved: quote does not match'
    );
    expect(dismissRefused(next, 'p').attention.map((x) => x.id)).toEqual(['n']);
  });

  it('keeps the list through storage and with the account that made the change', async () => {
    const me = { id: 7, email: 'reader@example.test', displayName: 'Reader' };
    const r = await flush(
      queued.outbox,
      refusing(new RequestError(400, 'no', true))
    );
    const mine = applyFlush({ ...queued, account: me }, r);
    expect(readSaved(JSON.stringify(mine)).attention).toHaveLength(2);
    // Another account never sees it; the same account gets it back.
    const out = signedOut(mine);
    expect(out.attention).toEqual([]);
    expect(
      signedIn(out, { id: 8, email: 'f@example.test', displayName: 'F' })
        .attention
    ).toEqual([]);
    expect(signedIn(out, me).attention).toHaveLength(2);
  });
});

describe('server errors and accounts', () => {
  const queued = withOutbox([
    { id: 'p', kind: 'progress', bookId: 1, place: at(2, 0) },
    {
      id: 'n',
      kind: 'annotate',
      bookId: 1,
      annotation: note('44444444-4444-4444-8444-444444444444', 'on a plane'),
    },
  ]);

  for (const status of [500, 502, 503, 408, 429]) {
    it(`keeps every change when the API answers ${status}`, async () => {
      const down: SyncApi = {
        saveProgress: async () => {
          throw new RequestError(status, 'busy');
        },
        createAnnotation: async () => {
          throw new RequestError(status, 'busy');
        },
      };
      const r = await flush(queued.outbox, down);
      expect(r.refused).toEqual([]);
      expect(r.stopped).toBe('offline');
      expect(applyFlush(queued, r).outbox.map((o) => o.id)).toEqual(['p', 'n']);
    });
  }

  it('reports a flush stopped by an account change as cancelled, not offline', async () => {
    let calls = 0;
    const api: SyncApi = {
      saveProgress: async (_b, place) => {
        calls += 1;
        return { progress: place, moved: true };
      },
      createAnnotation: async (_b, a) => {
        calls += 1;
        return { ...a, id: 1, version: 1 };
      },
    };
    // The account is still the same for the first change, then it changes.
    let checks = 0;
    const r = await flush(queued.outbox, api, () => ++checks <= 1);
    expect(calls).toBe(1);
    expect(r.done).toEqual(['p']);
    expect(r.stopped).toBe('cancelled');
    expect(applyFlush(queued, r).outbox.map((o) => o.id)).toEqual(['n']);
  });

  it('keeps unsent changes through sign-out and gives them back to the same account only', () => {
    const me = { id: 7, email: 'reader@example.test', displayName: 'Reader' };
    const other = {
      id: 8,
      email: 'friend@example.test',
      displayName: 'Friend',
    };
    const mine = { ...queued, account: me };

    const out = signedOut(mine);
    expect(out.account).toBeNull();
    expect(out.outbox).toEqual([]);
    expect(out.text).toEqual({});

    const friend = signedIn(out, other);
    expect(friend.outbox).toEqual([]);
    expect(friend.annotations).toEqual({});

    const back = signedIn(signedOut(friend), me);
    expect(back.account).toEqual(me);
    expect(back.outbox.map((o) => o.id)).toEqual(['p', 'n']);
    expect(back.parked).toEqual({});
  });

  it('parks the previous account when another signs in without signing out', () => {
    const me = { id: 7, email: 'reader@example.test', displayName: 'Reader' };
    const other = {
      id: 8,
      email: 'friend@example.test',
      displayName: 'Friend',
    };
    const friend = signedIn({ ...queued, account: me }, other);
    expect(friend.outbox).toEqual([]);
    expect(friend.parked['7'].outbox).toHaveLength(2);
  });

  it('reads parked changes back from storage', () => {
    const me = { id: 7, email: 'reader@example.test', displayName: 'Reader' };
    const raw = JSON.stringify(signedOut({ ...queued, account: me }));
    expect(readSaved(raw).parked['7'].outbox).toHaveLength(2);
  });
});

describe('offline-reading rights', () => {
  const chapter = (id: number) => ({
    id,
    position: 1,
    title: 'One',
    body: 'Text.',
  });
  const kept = {
    ...EMPTY,
    books: [
      { id: 1, title: 'Allowed', releaseDate: null, offlineAllowed: true },
      { id: 2, title: 'Online only', releaseDate: null, offlineAllowed: false },
    ],
    text: { '1:1': chapter(1), '2:1': chapter(2), '3:1': chapter(3) },
  };

  it('keeps chapter text only for titles that allow offline reading', () => {
    expect(mayKeepOffline(kept, 1)).toBe(true);
    expect(mayKeepOffline(kept, 2)).toBe(false);
    expect(mayKeepOffline(kept, 9)).toBe(false);
  });

  it('drops kept text when an editor withdraws the right or the title goes', () => {
    const next = withBooks(kept, [
      { id: 1, title: 'Allowed', releaseDate: null, offlineAllowed: false },
      { id: 2, title: 'Online only', releaseDate: null, offlineAllowed: false },
    ]);
    expect(next.text).toEqual({});
    const same = withBooks(kept, kept.books);
    expect(Object.keys(same.text)).toEqual(['1:1']);
  });
});

describe('places, quotes and storage', () => {
  it('takes the furthest of the device and the API', () => {
    expect(mergePlace(at(2, 1), at(1, 9))).toEqual(at(2, 1));
    expect(mergePlace(at(2, 1), at(2, 1, 500))).toEqual(at(2, 1, 500));
    expect(mergePlace(undefined, null)).toBeUndefined();
  });

  it('quotes the start of a paragraph exactly as the API checks it', () => {
    const [, second] = paragraphsOf('One.\n\n  Two words here.');
    const q = quoteFor(second)!;
    expect(second.slice(q.start, q.end)).toBe(q.quote);
    expect(q.quote).toBe('Two words here.');
    expect(quoteFor('   ')).toBeNull();
    const long = 'x'.repeat(79) + '😀 more';
    expect(quoteFor(long)!.quote).toBe('x'.repeat(79));
  });

  it('makes version 4 UUIDs', () => {
    expect(uuid()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
    );
  });

  it('reads back what it saved and treats damage as empty', () => {
    const saved: Saved = {
      ...EMPTY,
      places: { 1: at(2, 3) },
      outbox: [{ id: 'p', kind: 'progress', bookId: 1, place: at(2, 3) }],
    };
    expect(readSaved(JSON.stringify(saved))).toEqual(saved);
    for (const raw of [null, '', '{', '[]', '{"version":2}'])
      expect(readSaved(raw)).toEqual(EMPTY);
    const bad = readSaved(
      JSON.stringify({
        ...saved,
        places: { 1: 'x' },
        outbox: [{ kind: 'progress' }],
      })
    );
    expect(bad.places).toEqual({});
    expect(bad.outbox).toEqual([]);
  });
});
