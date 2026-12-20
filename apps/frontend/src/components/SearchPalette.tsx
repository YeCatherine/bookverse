'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type RefObject } from 'react';
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { quickSearch } from '@/lib/quick-search';
import { searchHref } from '@/lib/search';
import type { BookCard } from '@/lib/server-api';

type State =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'done'; books: BookCard[] }
  | { kind: 'failed' };

const DEBOUNCE_MS = 200;

/**
 * The search dialog itself (cmdk + Radix). Loaded on first use, so pages
 * that never open it don't download it (see SearchCommand).
 */
export default function SearchPalette({
  open,
  onOpenChange,
  returnFocus,
  initialQuery = '',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocus: RefObject<HTMLButtonElement | null>;
  /** Text typed before this code had loaded. */
  initialQuery?: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [state, setState] = useState<State>({ kind: 'idle' });
  // The highlighted option: the top book once results arrive, so Enter
  // right after typing opens it rather than the full results page.
  const [selected, setSelected] = useState('all-results');

  useEffect(() => {
    const words = query.trim();
    if (!words) {
      setState({ kind: 'idle' });
      return;
    }
    const abort = new AbortController();
    setState({ kind: 'loading' });
    const timer = setTimeout(() => {
      quickSearch(words, abort.signal).then(
        (books) => {
          setState({ kind: 'done', books });
          setSelected(books[0] ? `book-${books[0].id}` : 'all-results');
        },
        () => {
          if (!abort.signal.aborted) setState({ kind: 'failed' });
        },
      );
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query]);

  const changeOpen = (next: boolean) => {
    onOpenChange(next);
    if (!next) setQuery('');
  };

  const go = (href: string) => {
    changeOpen(false);
    router.push(href);
  };

  const words = query.trim();
  const status =
    state.kind === 'failed'
      ? 'Search is unavailable right now. Try the full search page.'
      : state.kind === 'done'
        ? state.books.length === 1
          ? '1 book found.'
          : `${state.books.length} books found.`
        : '';

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocus.current?.focus();
        }}
      >
        <DialogTitle className="sr-only">Search books</DialogTitle>
        <DialogDescription className="sr-only">
          Type a title, author or word. Use the arrow keys to choose and Enter
          to open.
        </DialogDescription>
        <Command
          shouldFilter={false}
          label="Search books"
          value={selected}
          onValueChange={setSelected}
        >
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder="Title, author or word…"
            aria-label="Search books"
          />
          <CommandList>
            {state.kind === 'done' && state.books.length > 0 && (
              <CommandGroup heading="Books">
                {state.books.map((book) => (
                  <CommandItem
                    key={book.id}
                    value={`book-${book.id}`}
                    onSelect={() => go(`/book/${book.id}`)}
                  >
                    <span className="min-w-0 flex-1 truncate">
                      {book.title}
                    </span>
                    <span className="shrink-0 text-sm text-forma-muted">
                      {book.author
                        ? `${book.author.firstName} ${book.author.lastName}`
                        : ''}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {words && (
              <CommandGroup heading="Search">
                <CommandItem
                  value="all-results"
                  onSelect={() => go(searchHref({ query: words }))}
                >
                  All results for “{words}”
                </CommandItem>
              </CommandGroup>
            )}
          </CommandList>
          <p
            role="status"
            className="border-t border-forma-border px-4 py-2 text-sm text-forma-muted empty:hidden"
          >
            {status}
          </p>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
