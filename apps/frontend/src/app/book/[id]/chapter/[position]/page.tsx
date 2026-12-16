'use client';
import Link from 'next/link';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { api, apiErrorMessage, isNotFound } from '@/lib/api';
import { RequestError } from '@/components/ui/RequestError';
import { Reader } from '@/components/reader/Reader';
import { FurtherNotice } from '@/components/reader/FurtherNotice';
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
  const progress = useReadingProgress(bookId, status === 'signed-in');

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

  const { report } = progress;
  const onPlaceChange = useCallback(
    (anchor: ReadingAnchor) => {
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
      paragraphs={chapter.body.split(/\n\s*\n/)}
      startAt={startAt}
      onPlaceChange={onPlaceChange}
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

export default ChapterPage;
