'use client';

import { lazy, Suspense, useEffect, useRef, useState } from 'react';

type PaletteModule = typeof import('@/components/SearchPalette');

// The dialog (cmdk + Radix, ~30 KB) is its own chunk: fetched on first open,
// or earlier when the pointer or focus reaches the button.
let loaded: PaletteModule | undefined;
export const loadPalette = () =>
  import('@/components/SearchPalette').then((module) => (loaded = module));
// If the chunk is already here, give React.lazy a thenable that has already
// settled, so the dialog itself renders on the first open. A promise, even a
// resolved one, makes lazy show the loading stand-in first, and React keeps a
// shown fallback for at least 300 ms.
const settled = (module: PaletteModule) =>
  ({
    then: (resolve: (value: PaletteModule) => void) => resolve(module),
  }) as Promise<PaletteModule>;
const SearchPalette = lazy(() => (loaded ? settled(loaded) : loadPalette()));

/**
 * Search palette trigger: the "Search books" button, and Ctrl+K / ⌘K from
 * anywhere. Only this part ships with every page.
 */
export function SearchCommand() {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  const [shortcut, setShortcut] = useState('Ctrl K');
  // Typed while the dialog's code is still loading; handed to it on arrival.
  const [early, setEarly] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);

  const show = (next: boolean) => {
    if (next) setUsed(true);
    else setEarly('');
    setOpen(next);
  };

  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setShortcut('⌘K');
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setUsed(true);
        setOpen((was) => !was);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={() => show(true)}
        onPointerEnter={() => void loadPalette()}
        onFocus={() => void loadPalette()}
        aria-keyshortcuts="Control+K Meta+K"
        className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-control border border-forma-border bg-forma-surface px-3 text-forma-muted transition-colors duration-forma hover:border-forma-border-strong hover:text-forma-text"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-4 w-4 fill-none stroke-current"
          strokeWidth={2}
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <span className="sr-only sm:not-sr-only">Search books</span>
        <kbd
          aria-hidden="true"
          className="hidden w-12 rounded border border-forma-border text-center font-body text-xs sm:inline-block"
        >
          {shortcut}
        </kbd>
      </button>
      {used && (
        <Suspense
          fallback={
            open ? <LoadingPalette value={early} onChange={setEarly} /> : null
          }
        >
          <SearchPalette
            open={open}
            onOpenChange={show}
            returnFocus={trigger}
            initialQuery={early}
          />
        </Suspense>
      )}
    </>
  );
}

/**
 * Stand-in while the dialog's code loads: looks like the dialog's search
 * field and keeps what is typed, so nothing is lost on a slow connection.
 */
function LoadingPalette({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-forma-overlay">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search books"
        className="fixed left-1/2 top-[12vh] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-card border border-forma-border bg-forma-surface-raised shadow-xl"
      >
        <div className="flex items-center gap-2 px-4">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-5 w-5 shrink-0 fill-none stroke-current text-forma-muted"
            strokeWidth={2}
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          {/* eslint-disable-next-line jsx-a11y/no-autofocus -- a dialog's field takes focus on open */}
          <input
            autoFocus
            aria-label="Search books"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder="Title, author or word…"
            className="min-h-12 w-full bg-transparent py-3 text-base text-forma-text placeholder:text-forma-muted focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
