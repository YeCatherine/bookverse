'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { type ResolvedAnchor, resolveAnchor } from '@bookverse/annotations';
import {
  type Annotation,
  createAnnotation,
  deleteAnnotation,
  getAnnotations,
  type NewAnnotation,
  updateNote,
} from '@/lib/reading';

/**
 * A highlight as the reader sees it: saved, being saved, or not saved (and
 * retryable with the same clientId, so a retry never makes a copy).
 */
export type AnnotationEntry = NewAnnotation & {
  id: number | null;
  version: number;
  status: 'saved' | 'saving' | 'failed';
  /** Another device changed the note: theirs, and the note kept here. */
  conflict: { mine: string | null; theirs: Annotation } | null;
  place: ResolvedAnchor;
};

type Stored = Omit<AnnotationEntry, 'place'>;

const fromApi = (annotation: Annotation): Stored => ({
  clientId: annotation.clientId,
  chapter: annotation.chapter,
  paragraph: annotation.paragraph,
  start: annotation.start,
  end: annotation.end,
  quote: annotation.quote,
  note: annotation.note,
  id: annotation.id,
  version: annotation.version,
  status: 'saved',
  conflict: null,
});

/** A v4 UUID; crypto.randomUUID needs a secure context, so a fallback. */
function newClientId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * The signed-in reader's highlights and notes in one chapter, placed in the
 * chapter's current text (see resolveAnchor), with every change saved to
 * the API. `message` reports the last outcome for a live region.
 */
export function useAnnotations(
  bookId: number,
  chapter: number | null,
  paragraphs: readonly string[],
  enabled: boolean,
) {
  const [stored, setStored] = useState<Stored[]>([]);
  const [message, setMessage] = useState('');

  useEffect(() => {
    setStored([]);
    if (!enabled || chapter === null) return;
    let current = true;
    getAnnotations(bookId)
      .then((all) => {
        if (!current) return;
        const loaded = all.filter((a) => a.chapter === chapter).map(fromApi);
        const known = new Set(loaded.map((a) => a.clientId));
        // Keep highlights added while the list was loading: the list was
        // asked for before they existed, so it does not have them.
        setStored((local) => [
          ...loaded,
          ...local.filter((a) => !known.has(a.clientId)),
        ]);
      })
      .catch(() => current && setMessage('Could not load your highlights.'));
    return () => {
      current = false;
    };
  }, [bookId, chapter, enabled]);

  const entries = useMemo<AnnotationEntry[]>(
    () =>
      stored
        .map((entry) => ({ ...entry, place: resolveAnchor(entry, paragraphs) }))
        .sort(
          (a, b) =>
            (a.place.kind === 'orphan' ? Infinity : a.place.paragraph) -
              (b.place.kind === 'orphan' ? Infinity : b.place.paragraph) ||
            a.start - b.start,
        ),
    [stored, paragraphs],
  );

  const patch = (clientId: string, change: Partial<Stored>) =>
    setStored((all) =>
      all.map((e) => (e.clientId === clientId ? { ...e, ...change } : e)),
    );

  const save = useCallback(
    async (draft: NewAnnotation) => {
      patch(draft.clientId, { status: 'saving' });
      try {
        const saved = await createAnnotation(bookId, draft);
        patch(draft.clientId, { ...fromApi(saved) });
        setMessage('Highlight saved.');
        return true;
      } catch {
        patch(draft.clientId, { status: 'failed' });
        setMessage('Highlight not saved. You can try again.');
        return false;
      }
    },
    [bookId],
  );

  /** Adds a highlight now and saves it. Returns its clientId. */
  const add = useCallback(
    (span: Omit<NewAnnotation, 'clientId' | 'chapter'>) => {
      if (chapter === null) return null;
      const draft: NewAnnotation = {
        ...span,
        chapter,
        clientId: newClientId(),
      };
      setStored((all) => [
        ...all,
        { ...draft, id: null, version: 0, status: 'saving', conflict: null },
      ]);
      void save(draft);
      return draft.clientId;
    },
    [chapter, save],
  );

  const retry = useCallback(
    (entry: AnnotationEntry) => {
      const { clientId, chapter, paragraph, start, end, quote, note } = entry;
      return save({ clientId, chapter, paragraph, start, end, quote, note });
    },
    [save],
  );

  const writeNote = useCallback(
    async (entry: AnnotationEntry, note: string | null, version: number) => {
      if (entry.id === null) return false;
      try {
        const result = await updateNote(entry.id, note, version);
        if (result.ok) {
          patch(entry.clientId, { ...fromApi(result.annotation) });
          setMessage('Note saved.');
          return true;
        }
        patch(entry.clientId, {
          conflict: { mine: note, theirs: result.current },
        });
        setMessage('This note was changed on another device.');
        return false;
      } catch {
        setMessage('Note not saved. Please try again.');
        return false;
      }
    },
    [],
  );

  const saveNote = useCallback(
    (entry: AnnotationEntry, note: string | null) =>
      writeNote(entry, note, entry.version),
    [writeNote],
  );

  /** Overwrites the other device's note with this one. */
  const keepMine = useCallback(
    (entry: AnnotationEntry) =>
      entry.conflict
        ? writeNote(entry, entry.conflict.mine, entry.conflict.theirs.version)
        : Promise.resolve(false),
    [writeNote],
  );

  /** Takes the other device's note and drops the one written here. */
  const keepTheirs = useCallback((entry: AnnotationEntry) => {
    if (!entry.conflict) return;
    patch(entry.clientId, { ...fromApi(entry.conflict.theirs) });
    setMessage('Kept the note from the other device.');
  }, []);

  const remove = useCallback(
    async (entry: AnnotationEntry) => {
      try {
        // A highlight whose save never answered may exist on the server:
        // the same clientId finds it (or makes it) so it can be deleted.
        const { clientId, chapter, paragraph, start, end, quote, note } = entry;
        const id =
          entry.id ??
          (
            await createAnnotation(bookId, {
              clientId,
              chapter,
              paragraph,
              start,
              end,
              quote,
              note,
            })
          ).id;
        await deleteAnnotation(id);
        setStored((all) => all.filter((e) => e.clientId !== entry.clientId));
        setMessage('Highlight deleted.');
        return true;
      } catch {
        setMessage('Could not delete the highlight. Please try again.');
        return false;
      }
    },
    [bookId],
  );

  return {
    entries,
    message,
    setMessage,
    add,
    retry,
    saveNote,
    keepMine,
    keepTheirs,
    remove,
  };
}
