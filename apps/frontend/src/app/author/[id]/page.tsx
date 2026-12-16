'use client';
import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { api, apiErrorMessage, isNotFound } from '@/lib/api';
import { RequestError } from '@/components/ui/RequestError';
import type { Author as AuthorItem } from '@/types/ContentItems';

const Author = () => {
  const { id } = useParams<{ id: string }>();
  const [contentItem, setContentItem] = useState<AuthorItem | null>(null);
  const entity = 'author';
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<AuthorItem>(`/${entity}/${id}`)
      .then((result) => setContentItem(result.data))
      .catch((err) =>
        setError(isNotFound(err) ? 'Author not found.' : apiErrorMessage(err)),
      );
  }, [id]);

  if (error) {
    return <RequestError message={error} entity={entity} />;
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="font-heading text-sm font-semibold uppercase tracking-widest text-forma-accent-text">
        Author
      </h1>
      {contentItem && (
        <div className="mt-4 space-y-1 font-heading text-2xl">
          <h2>First Name : {contentItem.firstName}</h2>
          <h2>Last Name : {contentItem.lastName}</h2>
        </div>
      )}
    </div>
  );
};

export default Author;
