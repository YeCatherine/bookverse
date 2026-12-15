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
    <h3 className="text-lg font-semibold mb-4">
      {id ? 'Update' : 'Create'} &quot;{entity}&quot; content item |{' '}
      <Link href={`/${entity}`}>Back to {entity} list</Link>
    </h3>
  );
};
