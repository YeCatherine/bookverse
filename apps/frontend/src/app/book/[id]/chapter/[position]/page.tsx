'use client';
import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { api, apiErrorMessage, isNotFound } from '@/lib/api';
import { RequestError } from '@/components/ui/RequestError';
import type { Chapter } from '@/types/ContentItems';

const ChapterPage = () => {
  const params = useParams<{ id: string; position: string }>();
  const [chapter, setChapter] = useState<Chapter | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bookHref = `/book/${params.id}`;

  useEffect(() => {
    setChapter(null);
    api
      .get<Chapter>(`/book/${params.id}/chapters/${params.position}`)
      .then((result) => setChapter(result.data))
      .catch((err) =>
        setError(isNotFound(err) ? 'Chapter not found.' : apiErrorMessage(err)),
      );
  }, [params.id, params.position]);

  if (error) {
    return <RequestError message={error} entity="book" />;
  }
  if (!chapter) {
    return null;
  }

  const navLink =
    'flex min-h-11 items-center rounded-card border border-forma-border bg-forma-surface px-4 py-2 text-forma-accent-text transition-colors duration-forma hover:bg-forma-subtle';

  return (
    <article className="mx-auto max-w-2xl px-4 py-8">
      <Link
        href={bookHref}
        className="inline-flex min-h-11 items-center text-forma-accent-text underline-offset-4 hover:underline"
      >
        Back to the book
      </Link>
      <h1 className="mt-4 font-heading text-4xl">
        Chapter {chapter.position}: {chapter.title}
      </h1>
      <div className="mt-6 space-y-5 text-lg leading-relaxed">
        {chapter.body.split(/\n\s*\n/).map((paragraph, i) => (
          <p key={i}>{paragraph}</p>
        ))}
      </div>
      <nav
        aria-label="Chapters"
        className="mt-10 flex flex-wrap justify-between gap-4"
      >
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
    </article>
  );
};

export default ChapterPage;
