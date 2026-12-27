// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY, RequestError } from './model';
import type { Account, Annotation, NewAnnotation, Place } from './model';

/** The API and the device storage, faked; the store itself is the real one. */
const h = vi.hoisted(() => ({
  disk: new Map<string, string>(),
  api: {} as Record<string, (...args: never[]) => unknown>,
  /** Storage keys that cannot be read, or written, right now. */
  unreadable: new Set<string>(),
  unwritable: new Set<string>(),
}));

vi.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  AppState: { addEventListener: () => ({ remove: () => undefined }) },
}));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => {
      if (h.unreadable.has(k)) throw new Error('Row too big');
      return h.disk.get(k) ?? null;
    },
    setItem: async (k: string, v: string) => {
      if (h.unwritable.has(k)) throw new Error('database is full');
      h.disk.set(k, v);
    },
  },
}));
vi.mock('./api', () => ({
  signIn: (...a: never[]) => h.api.signIn(...a),
  signOut: (...a: never[]) => h.api.signOut(...a),
  listBooks: (...a: never[]) => h.api.listBooks(...a),
  listChapters: (...a: never[]) => h.api.listChapters(...a),
  readChapter: (...a: never[]) => h.api.readChapter(...a),
  getProgress: (...a: never[]) => h.api.getProgress(...a),
  getAnnotations: (...a: never[]) => h.api.getAnnotations(...a),
  syncApi: {
    saveProgress: (...a: never[]) => h.api.saveProgress(...a),
    createAnnotation: (...a: never[]) => h.api.createAnnotation(...a),
  },
}));

import { StoreProvider, useStore } from './store';

type Store = ReturnType<typeof useStore>;

const ann = (a: NewAnnotation, id = 1): Annotation => ({
  ...a,
  id,
  version: 1,
});
const at = (chapter: number, paragraph = 0): Place => ({
  chapter,
  paragraph,
  offset: 0,
});
const reader: Account = { id: 7, email: 'a@example.test', displayName: 'A' };
const friend: Account = { id: 8, email: 'b@example.test', displayName: 'B' };

let root: Root | null = null;
let store: { current: Store };

/** Mounts the real StoreProvider and waits until it has read the device. */
async function mount() {
  await render();
  await vi.waitFor(() => expect(store.current.ready).toBe(true));
}

async function render() {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  store = { current: null as unknown as Store };
  const Probe = () => {
    store.current = useStore();
    return null;
  };
  root = createRoot(document.createElement('div'));
  await act(async () => {
    root!.render(createElement(StoreProvider, null, createElement(Probe)));
  });
}

const unmount = async () => {
  await act(async () => root?.unmount());
  root = null;
};

/** Runs `work` inside act so the store's state updates are flushed. */
const run = <T,>(work: () => Promise<T> | T) =>
  act(async () => {
    await work();
  });

/** A promise the test settles by hand: a request that is still in flight. */
function gate<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  h.disk.clear();
  h.unreadable.clear();
  h.unwritable.clear();
  h.api = {
    signIn: async () => reader,
    signOut: async () => undefined,
    listBooks: async () => [],
    saveProgress: async (_b: number, place: Place) => ({
      progress: place,
      moved: true,
    }),
    createAnnotation: async (_b: number, a: NewAnnotation) => ann(a),
  } as typeof h.api;
});

afterEach(async () => {
  await unmount();
});

describe('a sync that is running when the account changes', () => {
  it("does not apply or send the old account's changes to the new one", async () => {
    await mount();
    const first = gate<{ progress: Place; moved: boolean }>();
    const sent: string[] = [];
    h.api.saveProgress = (async (bookId: number) => {
      sent.push(`progress ${bookId}`);
      return first.promise;
    }) as never;
    h.api.createAnnotation = (async (_b: number, a: NewAnnotation) => {
      sent.push(`note ${a.clientId}`);
      return ann(a);
    }) as never;

    await run(() => store.current.signIn('a@example.test', 'pw'));
    await run(() => {
      store.current.setPlace(1, at(2));
      store.current.addNote(1, 1, 0, 'Hello there, reader', 'mine');
    });
    // The first request (A's place) is now in flight; A's note waits behind it.
    await vi.waitFor(() => expect(sent).toEqual(['progress 1']));

    h.api.signIn = async () => friend;
    await run(() => store.current.signOut());
    await run(() => store.current.signIn('b@example.test', 'pw'));
    expect(store.current.saved.account?.id).toBe(8);

    // A's answer arrives after B is signed in.
    first.resolve({ progress: at(5), moved: true });
    await act(async () => {
      await Promise.resolve();
    });

    const b = store.current.saved;
    expect(b.account?.id).toBe(8);
    expect(b.places).toEqual({});
    expect(b.annotations).toEqual({});
    expect(b.outbox).toEqual([]);
    expect(b.attention).toEqual([]);
    // A's second change was not sent as B; it waits, parked, for A.
    expect(sent).toEqual(['progress 1']);
    expect(b.parked['7'].outbox.map((o) => o.kind)).toEqual(['annotate']);
    // The stopped sync is not an outage: nothing says "offline".
    expect(store.current.sync).toBe('idle');
  });

  it("records what A's sync finished against A, not B", async () => {
    await mount();
    const first = gate<{ progress: Place; moved: boolean }>();
    h.api.saveProgress = (async () => first.promise) as never;
    await run(() => store.current.signIn('a@example.test', 'pw'));
    await run(() => store.current.setPlace(1, at(2)));
    // Start the sync without waiting for it: its request stays in flight.
    await act(async () => {
      void store.current.syncNow();
    });
    h.api.signIn = async () => friend;
    await run(() => store.current.signIn('b@example.test', 'pw'));
    first.resolve({ progress: at(2), moved: true });
    await act(async () => {
      await Promise.resolve();
    });
    // The change reached the API, so it no longer waits for A.
    expect(store.current.saved.parked['7']?.outbox ?? []).toEqual([]);
  });
});

describe('a sync that is running when the account switches away and back', () => {
  it('ends idle, not offline, when its request fails after A to B to A', async () => {
    await mount();
    const first = gate<{ progress: Place; moved: boolean }>();
    h.api.saveProgress = (async () => first.promise) as never;
    await run(() => store.current.signIn('a@example.test', 'pw'));
    await run(() => store.current.setPlace(1, at(2)));
    await act(async () => {
      void store.current.syncNow();
    });
    expect(store.current.sync).toBe('syncing');

    // A -> B -> A while A's request is still in flight.
    h.api.signIn = async () => friend;
    await run(() => store.current.signOut());
    await run(() => store.current.signIn('b@example.test', 'pw'));
    h.api.signIn = async () => reader;
    await run(() => store.current.signIn('a@example.test', 'pw'));
    expect(store.current.saved.account?.id).toBe(7);

    // The old sync's request now fails: that sync was cancelled, so this is
    // not an outage and must not show "offline".
    first.reject(new RequestError('offline', 'down'));
    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(store.current.sync).toBe('idle');
  });

  it('does not show signed-out when an old session request fails with 401 after A to B to A', async () => {
    await mount();
    const old = gate<never>();
    h.api.listBooks = (async () => old.promise) as never;
    await run(() => store.current.signIn('a@example.test', 'pw'));
    let refreshed: Promise<boolean> | undefined;
    await act(async () => {
      refreshed = store.current.refreshBooks();
    });

    // A -> B -> A while A's first request is still in flight.
    h.api.signIn = async () => friend;
    await run(() => store.current.signOut());
    await run(() => store.current.signIn('b@example.test', 'pw'));
    h.api.signIn = async () => reader;
    await run(() => store.current.signIn('a@example.test', 'pw'));

    // The old session's token is gone, so its request fails with 401. The new
    // session is fine: the store must not say the account is signed out.
    old.reject(new RequestError(401, 'expired'));
    await act(async () => {
      await refreshed;
    });
    expect(store.current.saved.account?.id).toBe(7);
    expect(store.current.sync).not.toBe('signed-out');
  });
});

describe('a book opened while the account changes', () => {
  it("does not put the old account's place and notes into the new one", async () => {
    await mount();
    const chapters = gate<{ id: number; position: number; title: string }[]>();
    h.api.listChapters = (async () => chapters.promise) as never;
    h.api.getProgress = (async () => at(9)) as never;
    h.api.getAnnotations = (async () => []) as never;
    await run(() => store.current.signIn('a@example.test', 'pw'));
    await act(async () => {
      void store.current.openBook(1);
    });
    h.api.signIn = async () => friend;
    await run(() => store.current.signIn('b@example.test', 'pw'));
    chapters.resolve([{ id: 1, position: 1, title: 'One' }]);
    await act(async () => {
      await Promise.resolve();
    });
    const b = store.current.saved;
    expect(b.account?.id).toBe(8);
    expect(b.chapters).toEqual({});
    expect(b.places).toEqual({});
  });
});

describe('signing out with changes waiting', () => {
  it('sends them after the same account signs back in, even after a restart', async () => {
    await mount();
    const calls: { bookId: number; place: Place }[] = [];
    let down = true;
    h.api.saveProgress = (async (bookId: number, place: Place) => {
      if (down) throw new RequestError('offline', 'down');
      calls.push({ bookId, place });
      return { progress: place, moved: true };
    }) as never;

    await run(() => store.current.signIn('a@example.test', 'pw'));
    await run(() => store.current.setPlace(1, at(3, 2)));
    await run(() => store.current.syncNow());
    expect(store.current.sync).toBe('offline');
    expect(store.current.saved.outbox).toHaveLength(1);

    await run(() => store.current.signOut());
    expect(store.current.saved.account).toBeNull();
    expect(store.current.saved.outbox).toEqual([]);
    expect(store.current.saved.parked['7'].outbox).toHaveLength(1);

    // The device restarts: only what AsyncStorage holds is left.
    await unmount();
    await mount();
    expect(store.current.saved.parked['7'].outbox).toHaveLength(1);

    down = false;
    await run(() => store.current.signIn('a@example.test', 'pw'));
    expect(store.current.saved.outbox).toHaveLength(1);
    await run(() => store.current.syncNow());
    expect(calls).toEqual([{ bookId: 1, place: at(3, 2) }]);
    expect(store.current.saved.outbox).toEqual([]);
    expect(store.current.saved.parked).toEqual({});
    expect(store.current.sync).toBe('idle');
  });
});

describe('opening an earlier chapter without a connection', () => {
  it('shows it, and still continues from the furthest place read', async () => {
    await mount();
    h.api.listBooks = async () => [
      { id: 1, title: 'Open', releaseDate: null, offlineAllowed: true },
    ];
    h.api.readChapter = (async (_b: number, position: number) => ({
      id: position,
      position,
      title: 'One',
      body: `Chapter ${position}.`,
    })) as never;
    await run(() => store.current.signIn('a@example.test', 'pw'));
    await run(() => store.current.refreshBooks());
    await run(() => store.current.loadChapter(1, 1));

    let down = true;
    const sent: Place[] = [];
    h.api.saveProgress = (async (_b: number, place: Place) => {
      if (down) throw new RequestError('offline', 'down');
      sent.push(place);
      return { progress: place, moved: true };
    }) as never;
    h.api.readChapter = (async () => {
      throw new RequestError('offline', 'down');
    }) as never;

    await run(() => store.current.setPlace(1, at(4, 7)));
    let opened: unknown;
    await run(async () => {
      opened = await store.current.loadChapter(1, 1);
      store.current.setPlace(1, at(1));
    });
    expect(opened).toMatchObject({ body: 'Chapter 1.' });
    expect(store.current.saved.places[1]).toEqual(at(4, 7));

    down = false;
    await run(() => store.current.syncNow());
    expect(sent).toEqual([at(4, 7)]);
    expect(store.current.saved.places[1]).toEqual(at(4, 7));
  });
});

describe('keeping chapter text for offline reading', () => {
  it('keeps text of a title the API allows offline, and only that title', async () => {
    await mount();
    h.api.listBooks = async () => [
      { id: 1, title: 'Open', releaseDate: null, offlineAllowed: true },
      { id: 2, title: 'Online only', releaseDate: null, offlineAllowed: false },
    ];
    h.api.readChapter = (async (bookId: number, position: number) => ({
      id: bookId * 10 + position,
      position,
      title: 'One',
      body: `Text of ${bookId}.`,
    })) as never;
    await run(() => store.current.signIn('a@example.test', 'pw'));
    await run(() => store.current.refreshBooks());
    await run(() => store.current.loadChapter(1, 1));
    await run(() => store.current.loadChapter(2, 1));
    expect(Object.keys(store.current.saved.text)).toEqual(['1:1']);

    // Offline later: the kept chapter still reads, the other does not.
    h.api.readChapter = (async () => {
      throw new RequestError('offline', 'down');
    }) as never;
    let kept: unknown;
    let other: unknown;
    await run(async () => {
      kept = await store.current.loadChapter(1, 1);
      other = await store.current.loadChapter(2, 1);
    });
    expect(kept).toMatchObject({ body: 'Text of 1.' });
    expect(other).toBeNull();
  });
});

describe('changes waiting on a device whose storage misbehaves', () => {
  const CACHE = 'bookverse.native.v1';
  const UNSENT = 'bookverse.native.unsent.v1';

  /** Leaves one unsent place of reader A on the device, then "restarts". */
  async function leaveUnsent() {
    await mount();
    h.api.saveProgress = (async () => {
      throw new RequestError('offline', 'down');
    }) as never;
    await run(() => store.current.signIn('a@example.test', 'pw'));
    await run(() => store.current.setPlace(1, at(3, 2)));
    await unmount();
  }

  it('never writes over what it could not read, and reads it on a retry', async () => {
    await leaveUnsent();
    const before = new Map(h.disk);

    h.unreadable.add(CACHE).add(UNSENT);
    await render();
    // Whatever the app does meanwhile stays off the disk.
    await run(() => store.current.signIn('a@example.test', 'pw'));
    await run(() => store.current.setPlace(2, at(1)));
    expect(h.disk).toEqual(before);
    expect(store.current.ready).toBe(false);
    expect(store.current.unreadable).toBe(true);

    h.unreadable.clear();
    await run(() => store.current.reload());
    expect(store.current.ready).toBe(true);
    expect(store.current.unreadable).toBe(false);
    expect(store.current.saved.account?.id).toBe(7);
    expect(store.current.saved.outbox).toMatchObject([
      { bookId: 1, place: at(3, 2) },
    ]);
  });

  it('keeps the changes when only the books and chapters cannot be read', async () => {
    await leaveUnsent();
    h.unreadable.add(CACHE);
    await mount();
    expect(store.current.saved.account?.id).toBe(7);
    expect(store.current.saved.outbox).toHaveLength(1);
  });

  it('reads changes an earlier version stored under one key, and moves them', async () => {
    const old = JSON.stringify({
      ...EMPTY,
      account: reader,
      places: { 1: at(3, 2) },
      outbox: [{ id: 'p', kind: 'progress', bookId: 1, place: at(3, 2) }],
      parked: {
        8: {
          places: {},
          annotations: {},
          outbox: [{ id: 'q', kind: 'progress', bookId: 2, place: at(1) }],
          attention: [],
        },
      },
    });
    h.disk.set(CACHE, old);
    h.api.saveProgress = (async () => {
      throw new RequestError('offline', 'down');
    }) as never;

    // While the old value cannot be read there is nothing to start from.
    h.unreadable.add(CACHE);
    await render();
    await vi.waitFor(() => expect(store.current.unreadable).toBe(true));
    expect(h.disk.get(CACHE)).toBe(old);
    // Until the changes are safe under the new key, the old value stays.
    h.unwritable.add(UNSENT);
    h.unreadable.clear();
    await run(() => store.current.reload());
    await run(() => store.current.setPlace(3, at(1)));
    expect(h.disk.get(CACHE)).toBe(old);
    h.unwritable.clear();

    await run(() => store.current.setPlace(3, at(2)));
    await unmount();
    await mount();
    expect(store.current.saved.account?.id).toBe(7);
    expect(store.current.saved.places[1]).toEqual(at(3, 2));
    expect(store.current.saved.outbox.map((o) => o.bookId)).toEqual([1, 3]);
    expect(store.current.saved.parked['8'].outbox).toHaveLength(1);
    expect(h.disk.get(CACHE)).not.toContain('outbox');
  });

  it("does not show one account's kept books and places to another", async () => {
    await leaveUnsent();
    // B's sign-in reached the unsent changes but not the rest of the disk.
    h.unwritable.add(CACHE);
    await mount();
    h.api.signIn = async () => friend;
    await run(() => store.current.signIn('b@example.test', 'pw'));
    await unmount();
    h.unwritable.clear();
    await mount();
    expect(store.current.saved.account?.id).toBe(8);
    expect(store.current.saved.places).toEqual({});
    expect(store.current.saved.outbox).toEqual([]);
    expect(store.current.saved.parked['7'].outbox).toHaveLength(1);
  });
});
