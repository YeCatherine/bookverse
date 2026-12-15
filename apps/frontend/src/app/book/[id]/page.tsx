'use client';
import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { API_BASE_URL, api, apiErrorMessage, isNotFound } from '@/lib/api';
import { RequestError } from '@/components/ui/RequestError';
import { ChapterList } from '@/components/ui/ChapterList';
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
    <div>
      <h1>Book</h1>
      {contentItem && (
        // The API draws the SVG; next/image would not optimise it anyway.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`${API_BASE_URL}/book/${contentItem.id}/cover.svg`}
          alt={`Cover of ${contentItem.title}`}
          width={200}
          height={300}
        />
      )}
      <h2>title : {contentItem?.title}</h2>
      {/* A calendar day from the API, shown as is: converting it to a Date
          would move it to the previous day for readers west of UTC. */}
      {contentItem && <p>Release date: {contentItem.releaseDate}</p>}
      {contentItem && <ChapterList bookId={contentItem.id} />}
      {contentItem?.createdAt}
      {contentItem?.updatedAt}
    </div>
  );
};

export default BookContentItemPage;
