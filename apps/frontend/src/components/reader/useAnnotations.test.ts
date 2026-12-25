import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Annotation, NewAnnotation } from '@/lib/reading';
import { useAnnotations } from './useAnnotations';

const reading = vi.hoisted(() => ({
  getAnnotations: vi.fn(),
  createAnnotation: vi.fn(),
}));
vi.mock('@/lib/reading', () => ({
  getAnnotations: reading.getAnnotations,
  createAnnotation: reading.createAnnotation,
  deleteAnnotation: vi.fn(),
  updateNote: vi.fn(),
}));

const paragraphs = [
  'The first paragraph of the chapter.',
  'This is paragraph 2. The orchard kept its pears.',
];

const saved = (draft: NewAnnotation, id: number): Annotation => ({
  ...draft,
  id,
  version: 1,
  createdAt: '2026-12-25T00:00:00.000Z',
  updatedAt: '2026-12-25T00:00:00.000Z',
});

/** A promise the test settles by hand. */
function later<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

beforeEach(() => {
  reading.getAnnotations.mockReset();
  reading.createAnnotation.mockReset();
  reading.createAnnotation.mockImplementation(
    async (_bookId: number, draft: NewAnnotation) => saved(draft, 7),
  );
});

describe('a highlight made while the chapter is still loading', () => {
  it('stays when the earlier list arrives', async () => {
    const list = later<Annotation[]>();
    reading.getAnnotations.mockReturnValue(list.promise);
    const { result } = renderHook(() => useAnnotations(1, 1, paragraphs, true));

    act(() => {
      result.current.add({
        paragraph: 1,
        start: 10,
        end: 19,
        quote: 'paragraph',
        note: null,
      });
    });
    await waitFor(() =>
      expect(result.current.message).toBe('Highlight saved.'),
    );
    // The list was asked for before the highlight existed, so it lacks it.
    await act(async () => list.resolve([]));

    expect(result.current.entries).toHaveLength(1);
    expect(result.current.entries[0]).toMatchObject({
      quote: 'paragraph',
      id: 7,
      status: 'saved',
    });
  });

  it('is listed once when the list already includes it', async () => {
    const list = later<Annotation[]>();
    reading.getAnnotations.mockReturnValue(list.promise);
    const { result } = renderHook(() => useAnnotations(1, 1, paragraphs, true));

    let clientId: string | null = null;
    act(() => {
      clientId = result.current.add({
        paragraph: 1,
        start: 10,
        end: 19,
        quote: 'paragraph',
        note: null,
      });
    });
    await waitFor(() =>
      expect(result.current.message).toBe('Highlight saved.'),
    );
    const draft = { chapter: 1, paragraph: 1, start: 10, end: 19 };
    const other = saved(
      { ...draft, clientId: 'other', quote: 'paragraph', note: 'from the web' },
      3,
    );
    const same = saved(
      { ...draft, clientId: clientId!, quote: 'paragraph', note: null },
      7,
    );
    await act(async () => list.resolve([other, same]));

    expect(result.current.entries.map((e) => e.clientId).sort()).toEqual(
      [clientId!, 'other'].sort(),
    );
  });
});
