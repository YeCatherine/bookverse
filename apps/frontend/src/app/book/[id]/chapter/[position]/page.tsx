'use client';
import Link from 'next/link';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Button } from '@forma/ui';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { api, apiErrorMessage, isNotFound } from '@/lib/api';
import { RequestError } from '@/components/ui/RequestError';
import { Reader } from '@/components/reader/Reader';
import { FurtherNotice } from '@/components/reader/FurtherNotice';
import { AnnotationsPanel } from '@/components/reader/AnnotationsPanel';
import { useAnnotations } from '@/components/reader/useAnnotations';
import { markSegments } from '@bookverse/annotations';
import { useReadingProgress } from '@/components/reader/useReadingProgress';
import { useAccount } from '@/components/account/AccountProvider';
import { placeFromQuery, placeHref } from '@/lib/reading';
import type { ReadingAnchor } from '@/lib/reading-anchor';
import type { Chapter } from '@/types/ContentItems';

const ChapterPage = () => {
  const params = useParams<{ id: string; position: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { status } = useAccount();
  const [chapter, setChapter] = useState<Chapter | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bookId = Number(params.id);
  const bookHref = `/book/${params.id}`;
  const signedIn = status === 'signed-in';
  const progress = useReadingProgress(bookId, signedIn);

  useEffect(() => {
    setChapter(null);
    api
      .get<Chapter>(`/book/${params.id}/chapters/${params.position}`)
      .then((result) => setChapter(result.data))
      .catch((err) =>
        setError(isNotFound(err) ? 'Chapter not found.' : apiErrorMessage(err)),
      );
  }, [params.id, params.position]);

  // `?p=<paragraph>&o=<thousandths>` opens the chapter at that place.
  const linked = placeFromQuery(new URLSearchParams(searchParams.toString()));
  const linkedParagraph = linked?.paragraph;
  const linkedOffset = linked?.offset;
  const startAt = useMemo<ReadingAnchor | null>(
    () =>
      linkedParagraph === undefined || linkedOffset === undefined
        ? null
        : { index: linkedParagraph, fraction: linkedOffset / 1000 },
    [linkedParagraph, linkedOffset],
  );

  const paragraphs = useMemo(
    () => (chapter ? chapter.body.split(/\n\s*\n/) : []),
    [chapter],
  );
  const notes = useAnnotations(
    bookId,
    chapter?.position ?? null,
    paragraphs,
    signedIn,
  );
  const [composing, setComposing] = useState<number | null>(null);
  // The paragraph under the toolbar, for "Note on this paragraph".
  const here = useRef(0);
  // The last text selected inside one paragraph: pressing a toolbar
  // button can clear the live selection before the press is handled.
  const selected = useRef<{
    paragraph: number;
    start: number;
    end: number;
  } | null>(null);

  useEffect(() => {
    const onSelectionChange = () => {
      const span = selectionInParagraph();
      if (span) selected.current = span;
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () =>
      document.removeEventListener('selectionchange', onSelectionChange);
  }, []);

  const highlightSelection = () => {
    const span = selectionInParagraph() ?? selected.current;
    selected.current = null;
    const text = span ? paragraphs[span.paragraph] : undefined;
    const quote = span && text?.slice(span.start, span.end);
    if (!span || !quote || !quote.trim()) {
      notes.setMessage('Select some text within one paragraph first.');
      return;
    }
    notes.add({ ...span, quote, note: null });
    window.getSelection()?.removeAllRanges();
  };

  const renderParagraph = useCallback(
    (text: string, index: number) => {
      const spans = notes.entries.flatMap((entry, i) =>
        entry.place.kind !== 'orphan' && entry.place.paragraph === index
          ? [{ id: i, start: entry.place.start, end: entry.place.end }]
          : [],
      );
      if (spans.length === 0) return text;
      return markSegments(text, spans).map((segment, i) =>
        segment.ids.length === 0 ? (
          segment.text
        ) : (
          <mark
            key={i}
            data-highlight=""
            className="rounded-sm bg-forma-accent-subtle text-forma-text underline decoration-forma-accent decoration-2 underline-offset-4"
          >
            {segment.text}
          </mark>
        ),
      );
    },
    [notes.entries],
  );

  const { report } = progress;
  const onPlaceChange = useCallback(
    (anchor: ReadingAnchor) => {
      here.current = anchor.index;
      if (!chapter) return;
      report({
        chapter: chapter.position,
        paragraph: anchor.index,
        offset: Math.round(anchor.fraction * 1000),
      });
    },
    [chapter, report],
  );

  if (error) {
    return <RequestError message={error} entity="book" />;
  }
  if (!chapter) {
    return null;
  }

  const navLink =
    'flex min-h-11 items-center rounded-card border border-forma-border bg-forma-surface px-4 py-2 text-forma-accent-text transition-colors duration-forma hover:bg-forma-subtle';
  const furthest = progress.furthest;

  return (
    <Reader
      heading={`Chapter ${chapter.position}: ${chapter.title}`}
      paragraphs={paragraphs}
      startAt={startAt}
      onPlaceChange={onPlaceChange}
      renderParagraph={signedIn ? renderParagraph : undefined}
      actions={
        signedIn && (
          <>
            <Button variant="ghost" onPress={highlightSelection}>
              Highlight selection
            </Button>
            <Button
              variant="ghost"
              onPress={() => {
                setComposing(here.current);
                document.getElementById('annotations')?.scrollIntoView();
              }}
            >
              Note on this paragraph
            </Button>
          </>
        )
      }
      notice={
        furthest && (
          <FurtherNotice
            furthest={furthest}
            onGoThere={() => router.push(placeHref(bookId, furthest))}
            onMakeThisMyPlace={progress.makeThisMyPlace}
          />
        )
      }
    >
      {signedIn && (
        <AnnotationsPanel
          entries={notes.entries}
          message={notes.message}
          composing={composing}
          onCompose={async (note) => {
            const paragraph = composing ?? 0;
            const text = paragraphs[paragraph] ?? '';
            const clientId = notes.add({
              paragraph,
              start: 0,
              end: text.length,
              quote: text,
              note,
            });
            return clientId !== null;
          }}
          onCancelCompose={() => setComposing(null)}
          onJump={(paragraph) =>
            router.push(
              placeHref(bookId, {
                chapter: chapter.position,
                paragraph,
                offset: 0,
              }),
            )
          }
          onRetry={notes.retry}
          onSaveNote={notes.saveNote}
          onKeepMine={notes.keepMine}
          onKeepTheirs={notes.keepTheirs}
          onDelete={notes.remove}
        />
      )}
      <nav
        aria-label="Chapters"
        className="mt-10 flex flex-wrap justify-between gap-4"
      >
        <Link
          href={bookHref}
          className="inline-flex min-h-11 items-center text-forma-accent-text underline-offset-4 hover:underline"
        >
          Back to the book
        </Link>
        {chapter.previous && (
          <Link
            href={`${bookHref}/chapter/${chapter.previous.position}`}
            rel="prev"
            className={navLink}
          >
            Previous: {chapter.previous.title}
          </Link>
        )}
        {chapter.next && (
          <Link
            href={`${bookHref}/chapter/${chapter.next.position}`}
            rel="next"
            className={`${navLink} ml-auto`}
          >
            Next: {chapter.next.title}
          </Link>
        )}
      </nav>
    </Reader>
  );
};

/**
 * The selection as a span of one reader paragraph (`p<n>` elements), in
 * characters of its text; null unless it starts and ends in the same one.
 */
function selectionInParagraph(): {
  paragraph: number;
  start: number;
  end: number;
} | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return null;
  }
  const range = selection.getRangeAt(0);
  const paragraphOf = (node: Node) =>
    (node instanceof Element ? node : node.parentElement)?.closest(
      '[data-testid="reader-text"] > p',
    );
  const element = paragraphOf(range.startContainer);
  if (!element || element !== paragraphOf(range.endContainer)) return null;
  const before = document.createRange();
  before.selectNodeContents(element);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  return {
    paragraph: Number(element.id.slice(1)) - 1,
    start,
    end: start + range.toString().length,
  };
}

export default ChapterPage;
