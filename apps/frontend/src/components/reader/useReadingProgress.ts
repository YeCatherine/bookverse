'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type Progress,
  type ReadingPlace,
  samePlace,
  saveProgress,
  saveProgressOnExit,
} from '@/lib/reading';

/** At most one save per this many milliseconds while the reader scrolls. */
export const SAVE_INTERVAL_MS = 2000;

/**
 * True when `furthest` is a later paragraph than `place`. Offsets inside a
 * paragraph do not count: arriving at a linked place may land a hair
 * before it, and that is not "behind".
 */
export const isBehind = (place: ReadingPlace, furthest: ReadingPlace) =>
  place.chapter < furthest.chapter ||
  (place.chapter === furthest.chapter && place.paragraph < furthest.paragraph);

const isSent = (sent: { current: ReadingPlace | null }, place: ReadingPlace) =>
  sent.current !== null && samePlace(place, sent.current);

/**
 * Keeps a signed-in reader's place in a book on the server.
 *
 * `report` takes every place the reader passes; saves go out at most every
 * SAVE_INTERVAL_MS (the last place wins), and immediately when the page is
 * hidden, closed or left (with `keepalive`, so they outlive it).
 *
 * The API only moves a place forward. When it answers `moved: false` the
 * reader is behind where they got to (on this or another device):
 * `furthest` holds that place until they either read past it or choose
 * `makeThisMyPlace`, which saves the current place as a deliberate move back.
 */
export function useReadingProgress(bookId: number, enabled: boolean) {
  const [furthest, setFurthest] = useState<Progress | null>(null);
  const latest = useRef<ReadingPlace | null>(null);
  const sent = useRef<ReadingPlace | null>(null);
  const lastSentAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const send = useCallback(async () => {
    timer.current = null;
    const place = latest.current;
    if (!place || isSent(sent, place)) return;
    sent.current = place;
    lastSentAt.current = Date.now();
    try {
      const result = await saveProgress(bookId, place);
      setFurthest(
        !result.moved && isBehind(place, result.progress)
          ? result.progress
          : null,
      );
    } catch {
      // Not saved: the next place the reader reaches tries again.
      sent.current = null;
    }
  }, [bookId]);

  const report = useCallback(
    (place: ReadingPlace) => {
      if (!enabled) return;
      latest.current = place;
      if (timer.current !== null || isSent(sent, place)) return;
      const wait = Math.max(
        0,
        SAVE_INTERVAL_MS - (Date.now() - lastSentAt.current),
      );
      timer.current = setTimeout(send, wait);
    },
    [enabled, send],
  );

  // Leaving: the hidden tab, the closed page and in-app navigation.
  useEffect(() => {
    if (!enabled) return;
    const flush = () => {
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
      const place = latest.current;
      if (!place || isSent(sent, place)) return;
      sent.current = place;
      saveProgressOnExit(bookId, place);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
      flush();
    };
  }, [bookId, enabled]);

  const makeThisMyPlace = useCallback(async () => {
    const place = latest.current;
    if (!place) return;
    await saveProgress(bookId, place, true);
    sent.current = place;
    lastSentAt.current = Date.now();
    setFurthest(null);
  }, [bookId]);

  return { report, furthest, makeThisMyPlace };
}
