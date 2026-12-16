'use client';
import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { API_BASE_URL, api, apiErrorMessage, isNotFound } from '@/lib/api';
import { RequestError } from '@/components/ui/RequestError';
import { ChapterList } from '@/components/ui/ChapterList';
import { AddToList } from '@/components/library/AddToList';
import type { Book } from '@/types/ContentItems';

const BookContentItemPage = () => {
  const { id } = useParams<{ id: string }>();
  const [contentItem, setContentItem] = useState<Book | null>(null);
  const entity = 'book';

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<Book>(`/${entity}/${id}`)
      .then((result) => setContentItem(result.data))
      .catch((err) =>
        setError(isNotFound(err) ? 'Book not found.' : apiErrorMessage(err)),
      );
  }, [id]);

  if (error) {
    return <RequestError message={error} entity={entity} />;
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="font-heading text-sm font-semibold uppercase tracking-widest text-forma-accent-text">
        Book
      </h1>
      {contentItem && (
        <div className="mt-4 grid gap-8 sm:grid-cols-[200px_1fr]">
          {/* The API draws the SVG; next/image would not optimise it anyway. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`${API_BASE_URL}/book/${contentItem.id}/cover.svg`}
            alt={`Cover of ${contentItem.title}`}
            width={200}
            height={300}
            className="rounded-card shadow-md"
          />
          <div>
            <h2 className="font-heading text-4xl">{contentItem.title}</h2>
            {contentItem.author && (
              <p className="mt-2 text-xl italic text-forma-muted">
                {contentItem.author.firstName} {contentItem.author.lastName}
              </p>
            )}
            {/* A calendar day from the API, shown as is: converting it to a
                Date would move it to the previous day west of UTC. */}
            <p className="mt-4">Release date: {contentItem.releaseDate}</p>
            <p className="text-forma-muted">{contentItem.pageCount} pages</p>
            <AddToList bookId={contentItem.id} title={contentItem.title} />
            <ChapterList bookId={contentItem.id} />
          </div>
        </div>
      )}
    </div>
  );
};

export default BookContentItemPage;
