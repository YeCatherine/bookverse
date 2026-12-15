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

  return (
    <article>
      <Link href={bookHref}>Back to the book</Link>
      <h1>
        Chapter {chapter.position}: {chapter.title}
      </h1>
      {chapter.body.split(/\n\s*\n/).map((paragraph, i) => (
        <p key={i}>{paragraph}</p>
      ))}
      <nav aria-label="Chapters">
        {chapter.previous && (
          <Link
            href={`${bookHref}/chapter/${chapter.previous.position}`}
            rel="prev"
          >
            Previous: {chapter.previous.title}
          </Link>
        )}{' '}
        {chapter.next && (
          <Link
            href={`${bookHref}/chapter/${chapter.next.position}`}
            rel="next"
          >
            Next: {chapter.next.title}
          </Link>
        )}
      </nav>
    </article>
  );
};

export default ChapterPage;
