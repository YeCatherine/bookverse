import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';
import * as api from './api';
import {
  applyFlushFor,
  dismissRefused,
  EMPTY,
  enqueue,
  flush,
  fromStored,
  furthest,
  mergePlace,
  quoteFor,
  RequestError,
  mayKeepOffline,
  signedIn,
  signedOut,
  toStored,
  uuid,
  withBooks,
} from './model';
import type { Chapter, Place, Saved } from './model';

/** Books, chapters, places and notes; before UNSENT_KEY existed, everything. */
const CACHE_KEY = 'bookverse.native.v1';
/** The changes the API does not have yet, and whose they are. */
const UNSENT_KEY = 'bookverse.native.unsent.v1';
/** While changes wait, try to send them this often. */
const RETRY_MS = 4000;
/** Reading moves often; the place is sent once it settles. */
const PLACE_SETTLE_MS = 1500;

export type SyncState = 'idle' | 'syncing' | 'offline' | 'signed-out';

type Store = {
  saved: Saved;
  ready: boolean;
  /** The device's storage could not be read: nothing is shown or written. */
  unreadable: boolean;
  /** Reads the device's storage again. */
  reload: () => Promise<void>;
  sync: SyncState;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshBooks: () => Promise<boolean>;
  openBook: (bookId: number) => Promise<boolean>;
  loadChapter: (bookId: number, position: number) => Promise<Chapter | null>;
  setPlace: (bookId: number, place: Place) => void;
  addNote: (
    bookId: number,
    chapter: number,
    paragraph: number,
    text: string,
    note: string
  ) => boolean;
  syncNow: () => Promise<void>;
  /** Take a refused change off the needs-attention list. */
  dismiss: (id: string) => void;
};

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState<Saved>(EMPTY);
  const [ready, setReady] = useState(false);
  const [unreadable, setUnreadable] = useState(false);
  const [sync, setSync] = useState<SyncState>('idle');
  const current = useRef<Saved>(EMPTY);
  const syncing = useRef(false);
  /** Set once the device was read: before that a write could destroy changes. */
  const mayWrite = useRef(false);
  /** Writes run one after another, so an older state never lands last. */
  const writes = useRef(Promise.resolve());
  /** Counts account changes (A to B to A is two), so a sync can tell it was left behind. */
  const accountChanges = useRef(0);
  const placeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reload = useCallback(async () => {
    try {
      const unsent = await AsyncStorage.getItem(UNSENT_KEY);
      const cache = await AsyncStorage.getItem(CACHE_KEY).catch((e) => {
        // Without unsent changes of its own key this value may hold them.
        if (unsent === null) throw e;
        return null;
      });
      current.current = fromStored(unsent, cache);
    } catch {
      setUnreadable(true);
      return;
    }
    mayWrite.current = true;
    setSaved(current.current);
    setUnreadable(false);
    setReady(true);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const update = useCallback((change: (s: Saved) => Saved) => {
    const next = change(current.current);
    if (next.account?.id !== current.current.account?.id)
      accountChanges.current += 1;
    current.current = next;
    setSaved(next);
    if (!mayWrite.current) return;
    const { unsent, cache } = toStored(next);
    // The changes first: the cache may replace an earlier version's value that
    // still holds them, so it is written only once they are safe.
    writes.current = writes.current
      .then(() => AsyncStorage.setItem(UNSENT_KEY, unsent))
      .then(() => AsyncStorage.setItem(CACHE_KEY, cache))
      .catch(() => undefined);
  }, []);

  const syncNow = useCallback(async () => {
    if (syncing.current || !current.current.account) return;
    if (current.current.outbox.length === 0) {
      setSync((s) => (s === 'syncing' ? 'idle' : s));
      return;
    }
    syncing.current = true;
    setSync('syncing');
    // The sync belongs to this account: if another signs in meanwhile, the
    // rest is not sent and the answer is kept with this account, not shown.
    // Switching away and back (A to B to A) still ends it: it is not "same".
    const accountId = current.current.account.id;
    const changes = accountChanges.current;
    const same = () =>
      accountChanges.current === changes &&
      current.current.account?.id === accountId;
    try {
      const result = await flush(current.current.outbox, api.syncApi, same);
      update((s) => applyFlushFor(s, accountId, result));
      // A sync the account change cancelled is not an outage: it is idle.
      if (same()) {
        setSync(
          result.stopped === 'cancelled' ? 'idle' : result.stopped ?? 'idle'
        );
      }
    } finally {
      syncing.current = false;
    }
  }, [update]);

  // Retry while anything waits, and whenever the app comes back to the front.
  useEffect(() => {
    if (!ready) return;
    void syncNow();
    const timer = setInterval(() => {
      if (current.current.outbox.length > 0) void syncNow();
    }, RETRY_MS);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncNow();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [ready, syncNow]);

  const dismiss = useCallback(
    (id: string) => update((s) => dismissRefused(s, id)),
    [update]
  );

  const signIn = useCallback(
    async (email: string, password: string) => {
      const account = await api.signIn(email, password);
      // Another account's place and notes never carry over.
      // Another account's place and notes never show; its unsent changes wait.
      update((s) => signedIn(s, account));
      setSync('idle');
    },
    [update]
  );

  const signOut = useCallback(async () => {
    await api.signOut().catch(() => undefined);
    update(signedOut);
    setSync('idle');
  }, [update]);

  const online = useCallback(
    async <T,>(work: () => Promise<T>): Promise<T | null> => {
      const accountId = current.current.account?.id;
      const changes = accountChanges.current;
      // A request belongs to the session that sent it: after any account
      // change (A to B to A included) its answer and its failure are old news.
      const same = () =>
        accountChanges.current === changes &&
        current.current.account?.id === accountId;
      try {
        const value = await work();
        if (!same()) return null;
        setSync((s) => (s === 'offline' ? 'idle' : s));
        return value;
      } catch (e) {
        if (!same()) return null;
        if (e instanceof RequestError && e.status === 'offline')
          setSync('offline');
        else if (e instanceof RequestError && e.status === 401)
          setSync('signed-out');
        else throw e;
        return null;
      }
    },
    []
  );

  const refreshBooks = useCallback(async () => {
    const books = await online(api.listBooks);
    // Rights may have changed: kept text of online-only titles is dropped.
    if (books) update((s) => withBooks(s, books));
    return books !== null;
  }, [online, update]);

  const openBook = useCallback(
    async (bookId: number) => {
      const loaded = await online(() =>
        Promise.all([
          api.listChapters(bookId),
          api.getProgress(bookId),
          api.getAnnotations(bookId),
        ])
      );
      if (!loaded) return false;
      const [chapters, progress, annotations] = loaded;
      update((s) => ({
        ...s,
        chapters: { ...s.chapters, [bookId]: chapters },
        places: Object.assign(
          { ...s.places },
          (() => {
            const place = mergePlace(s.places[bookId], progress);
            return place ? { [bookId]: place } : {};
          })()
        ),
        annotations: { ...s.annotations, [bookId]: annotations },
      }));
      return true;
    },
    [online, update]
  );

  const loadChapter = useCallback(
    async (bookId: number, position: number) => {
      const key = `${bookId}:${position}`;
      const chapter = await online(() => api.readChapter(bookId, position));
      // Kept for offline reading only where the title's rights allow it.
      if (chapter && mayKeepOffline(current.current, bookId))
        update((s) => ({ ...s, text: { ...s.text, [key]: chapter } }));
      return chapter ?? current.current.text[key] ?? null;
    },
    [online, update]
  );

  const setPlace = useCallback(
    (bookId: number, place: Place) => {
      update((s) => ({
        ...s,
        places: {
          ...s.places,
          [bookId]: furthest(s.places[bookId], place) ?? place,
        },
        outbox: enqueue(s.outbox, {
          id: uuid(),
          kind: 'progress',
          bookId,
          place,
        }),
      }));
      if (placeTimer.current) clearTimeout(placeTimer.current);
      placeTimer.current = setTimeout(() => void syncNow(), PLACE_SETTLE_MS);
    },
    [update, syncNow]
  );

  const addNote = useCallback(
    (
      bookId: number,
      chapter: number,
      paragraph: number,
      text: string,
      note: string
    ) => {
      const span = quoteFor(text);
      if (!span) return false;
      const annotation = {
        clientId: uuid(),
        chapter,
        paragraph,
        ...span,
        note: note.trim() || null,
      };
      update((s) => ({
        ...s,
        outbox: enqueue(s.outbox, {
          id: uuid(),
          kind: 'annotate',
          bookId,
          annotation,
        }),
      }));
      void syncNow();
      return true;
    },
    [update, syncNow]
  );

  return (
    <StoreContext.Provider
      value={{
        saved,
        ready,
        unreadable,
        reload,
        sync,
        signIn,
        signOut,
        refreshBooks,
        openBook,
        loadChapter,
        setPlace,
        addNote,
        syncNow,
        dismiss,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const value = useContext(StoreContext);
  if (!value) throw new Error('useStore outside StoreProvider');
  return value;
}
