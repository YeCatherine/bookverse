import Link from 'next/link';
import React from 'react';

export const DeleteFormEntityHeader = ({
  entity = 'author',
}: {
  entity: string;
}) => {
  return (
    <div className="mb-6">
      <Link
        href={`/${entity}`}
        className="inline-flex min-h-11 items-center text-forma-accent-text underline underline-offset-4"
      >
        Back to {entity} list
      </Link>
      <h1 className="font-heading text-3xl text-forma-text">Delete {entity}</h1>
    </div>
  );
};
