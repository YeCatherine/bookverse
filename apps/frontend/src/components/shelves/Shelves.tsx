'use client';
import Link from 'next/link';
import React, { useEffect, useRef, useState } from 'react';
import { BookCover } from '@/components/BookCover';
import type { ShelfBook, ShelfScene } from './scene';

type State = 'loading' | 'ready' | 'unavailable';

/**
 * The bookcase. The 3D picture is an extra for pointer users: every book is
 * also a link in the list below it, which works without WebGL or a mouse.
 */
export function Shelves({ books }: { books: ShelfBook[] }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<ShelfScene | null>(null);
  const [state, setState] = useState<State>('loading');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = books.find((book) => book.id === selectedId) ?? null;

  useEffect(() => {
    let current = true;
    setSelectedId(null);
    // three.js is large, so only this page loads it, after the list shows.
    import('./scene')
      .then(({ createShelfScene }) => {
        if (!current || !host.current) return;
        scene.current = createShelfScene(host.current, {
          books,
          reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)')
            .matches,
          onSelect: setSelectedId,
          onLost: () => setState('unavailable'),
        });
        setState('ready');
      })
      .catch(() => current && setState('unavailable'));
    return () => {
      current = false;
      scene.current?.dispose();
      scene.current = null;
    };
  }, [books]);

  useEffect(() => {
    scene.current?.select(selectedId);
    if (selectedId === null) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedId(null);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [selectedId]);

  return (
    <>
      {state !== 'unavailable' && (
        <div className="relative">
          <div
            ref={host}
            data-testid="bookcase"
            data-state={state}
            className="aspect-[5/9] w-full overflow-hidden sm:aspect-square lg:aspect-[19/10]"
          />
          <div
            aria-live="polite"
            className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center px-4"
          >
            {selected && (
              <div className="pointer-events-auto flex w-full max-w-xl flex-wrap items-center gap-x-6 gap-y-3 rounded-card border border-[#c9a45c]/60 bg-[#1f0a0f]/95 px-6 py-4 shadow-2xl">
                <div className="min-w-48 flex-1">
                  <p className="font-heading text-xl font-semibold">
                    {selected.title}
                  </p>
                  <p className="text-[#e9dcc6]">
                    {selected.author && (
                      <span className="italic">{selected.author}, </span>
                    )}
                    {selected.pageCount} pages
                  </p>
                </div>
                <Link href={`/book/${selected.id}`} className="bv-gilt-button">
                  Open the book
                </Link>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="min-h-11 px-2 underline underline-offset-4"
                >
                  Put it back
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      <h2 className="bv-rule mt-10 font-heading text-2xl font-semibold">
        On these shelves
      </h2>
      <ul
        className={`mt-6 grid gap-x-8 gap-y-2 ${
          state === 'unavailable'
            ? 'grid-cols-2 gap-y-8 sm:grid-cols-4'
            : 'sm:grid-cols-2 lg:grid-cols-3'
        }`}
      >
        {books.map((book) => (
          <li key={book.id}>
            <Link
              href={`/book/${book.id}`}
              onFocus={() => scene.current?.highlight(book.id)}
              onBlur={() => scene.current?.highlight(null)}
              onMouseEnter={() => scene.current?.highlight(book.id)}
              onMouseLeave={() => scene.current?.highlight(null)}
              className="group block min-h-11 py-2"
            >
              {state === 'unavailable' && (
                <BookCover
                  id={book.id}
                  title={book.title}
                  width={240}
                  className="mb-3 h-auto w-full"
                />
              )}
              <span className="block font-heading text-lg font-semibold group-hover:underline">
                {book.title}
              </span>
              {book.author && (
                <span className="block italic text-[#e9dcc6]">
                  {book.author}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
