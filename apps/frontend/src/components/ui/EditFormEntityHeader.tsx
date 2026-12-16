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
    <h3 className="mb-6 font-heading text-2xl text-forma-text">
      {id ? 'Update' : 'Create'} &quot;{entity}&quot; content item |{' '}
      <Link
        href={`/${entity}`}
        className="text-forma-accent-text underline underline-offset-4"
      >
        Back to {entity} list
      </Link>
    </h3>
  );
};
