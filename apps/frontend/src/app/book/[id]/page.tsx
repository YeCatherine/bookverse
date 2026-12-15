'use client';
import React, { useEffect, useState } from 'react';
import { api, apiErrorMessage, isNotFound } from '@/lib/api';
import { RequestError } from '@/components/ui/RequestError';
import type { Book } from '@/types/ContentItems';

const BookContentItemPage = ({ params }: { params: { id: string } }) => {
  const [contentItem, setContentItem] = useState<Book | null>(null);
  const entity = 'book';

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<Book>(`/${entity}/${params.id}`)
      .then((result) => setContentItem(result.data))
      .catch((err) =>
        setError(isNotFound(err) ? 'Book not found.' : apiErrorMessage(err)),
      );
  }, [params.id]);

  if (error) {
    return <RequestError message={error} entity={entity} />;
  }

  return (
    <div>
      <h1>Book</h1>
      <h2>title : {contentItem?.title}</h2>
      {/* A calendar day from the API, shown as is: converting it to a Date
          would move it to the previous day for readers west of UTC. */}
      {contentItem && <p>Release date: {contentItem.releaseDate}</p>}
      {contentItem?.createdAt}
      {contentItem?.updatedAt}
    </div>
  );
};

export default BookContentItemPage;
