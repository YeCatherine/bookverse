import Link from 'next/link';
import React from 'react';

export const EditFormEntityHeader = ({
  id,
  entity = 'book',
}: {
  entity: string;
  /** Set when editing an existing item. */
  id?: string;
}) => {
  return (
    <div className="mb-6">
      <Link
        href={`/${entity}`}
        className="inline-flex min-h-11 items-center text-forma-accent-text underline underline-offset-4"
      >
        Back to {entity} list
      </Link>
      <h1 className="font-heading text-3xl text-forma-text">
        {id ? `Edit ${entity}` : `Add ${entity}`}
      </h1>
    </div>
  );
};
