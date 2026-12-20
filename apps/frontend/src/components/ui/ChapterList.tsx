'use client';
import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { api, apiErrorMessage } from '@/lib/api';
import type { ChapterSummary } from '@/types/ContentItems';

/** The chapters of a book, linking to the reader. */
export const ChapterList = ({ bookId }: { bookId: number }) => {
  const [chapters, setChapters] = useState<ChapterSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<ChapterSummary[]>(`/book/${bookId}/chapters`)
      .then((result) => setChapters(result.data))
      .catch((err) => setError(apiErrorMessage(err)));
  }, [bookId]);

  if (error) {
    return (
      <p role="alert" className="text-forma-danger">
        Chapters could not be loaded: {error}
      </p>
    );
  }
  if (!chapters) {
    return null;
  }
  return (
    <section aria-labelledby="chapters-heading" className="mt-8">
      <h2 id="chapters-heading" className="font-heading text-2xl">
        Chapters
      </h2>
      {chapters.length === 0 ? (
        <p className="mt-2 text-forma-muted">No chapters yet.</p>
      ) : (
        <ol className="mt-2 list-decimal pl-6">
          {chapters.map((chapter) => (
            <li key={chapter.id}>
              <Link
                href={`/book/${bookId}/chapter/${chapter.position}`}
                className="inline-flex min-h-11 items-center text-forma-accent-text underline-offset-4 hover:underline"
              >
                {chapter.title}
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};
