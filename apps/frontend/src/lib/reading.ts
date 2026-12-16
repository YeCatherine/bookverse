import axios from 'axios';
import { accountApi } from '@/lib/account';
import { API_BASE_URL } from '@/lib/api';

/** A place in a book: paragraph from 0, offset into it in thousandths. */
export type ReadingPlace = {
  chapter: number;
  paragraph: number;
  offset: number;
};

export type Progress = ReadingPlace & { updatedAt: string };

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
  createdAt: string;
  updatedAt: string;
};

export type NewAnnotation = Pick<
  Annotation,
  'clientId' | 'chapter' | 'paragraph' | 'start' | 'end' | 'quote' | 'note'
>;

/** Same place: the order the API uses. */
export const samePlace = (a: ReadingPlace, b: ReadingPlace) =>
  a.chapter === b.chapter &&
  a.paragraph === b.paragraph &&
  a.offset === b.offset;

/** Query string that opens a chapter at a place: `?p=<paragraph>&o=<offset>`. */
export const placeHref = (bookId: number | string, place: ReadingPlace) =>
  `/book/${bookId}/chapter/${place.chapter}?p=${place.paragraph}&o=${place.offset}`;

/** The place a chapter URL asks for, or null. */
export function placeFromQuery(
  params: URLSearchParams,
): { paragraph: number; offset: number } | null {
  const p = params.get('p');
  if (p === null || !/^\d{1,5}$/.test(p)) return null;
  const o = params.get('o') ?? '0';
  const offset = /^\d{1,4}$/.test(o) ? Math.min(Number(o), 1000) : 0;
  return { paragraph: Number(p), offset };
}

export async function getProgress(bookId: number): Promise<Progress | null> {
  const { data } = await accountApi.get<{ progress: Progress | null }>(
    `/reading/books/${bookId}/progress`,
  );
  return data.progress;
}

export type SaveResult = { progress: Progress; moved: boolean };

/**
 * Saves the place. The API only moves forward unless `backward` is set; a
 * `moved: false` answer carries the furthest place read (on any device).
 */
export async function saveProgress(
  bookId: number,
  place: ReadingPlace,
  backward = false,
): Promise<SaveResult> {
  const { data } = await accountApi.put<SaveResult>(
    `/reading/books/${bookId}/progress`,
    backward ? { ...place, backward: true } : place,
  );
  return data;
}

/**
 * The same save for a page that is going away: `keepalive` lets the request
 * outlive the page. Best effort; nothing waits for the answer.
 */
export function saveProgressOnExit(bookId: number, place: ReadingPlace) {
  try {
    void fetch(`${API_BASE_URL}/reading/books/${bookId}/progress`, {
      method: 'PUT',
      keepalive: true,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-BookVerse-CSRF': '1',
      },
      body: JSON.stringify(place),
    }).catch(() => undefined);
  } catch {
    // No fetch keepalive here: the throttled saves are what remains.
  }
}

export async function getAnnotations(bookId: number): Promise<Annotation[]> {
  const { data } = await accountApi.get<Annotation[]>(
    `/reading/books/${bookId}/annotations`,
  );
  return data;
}

/**
 * Creates a highlight. Retrying with the same clientId returns the first
 * one instead of making a copy, so a failed request is safe to repeat.
 */
export async function createAnnotation(
  bookId: number,
  annotation: NewAnnotation,
): Promise<Annotation> {
  const { data } = await accountApi.post<Annotation>(
    `/reading/books/${bookId}/annotations`,
    annotation,
  );
  return data;
}

export type NoteUpdate =
  | { ok: true; annotation: Annotation }
  /** Edited elsewhere since `version`: `current` is what is stored now. */
  | { ok: false; current: Annotation };

export async function updateNote(
  id: number,
  note: string | null,
  version: number,
): Promise<NoteUpdate> {
  try {
    const { data } = await accountApi.patch<Annotation>(
      `/reading/annotations/${id}`,
      { note, version },
    );
    return { ok: true, annotation: data };
  } catch (error) {
    const current = axios.isAxiosError(error)
      ? (error.response?.data as { current?: Annotation } | undefined)?.current
      : undefined;
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 409 &&
      current
    ) {
      return { ok: false, current };
    }
    throw error;
  }
}

export async function deleteAnnotation(id: number): Promise<void> {
  await accountApi.delete(`/reading/annotations/${id}`);
}
