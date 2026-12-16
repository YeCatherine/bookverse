import Link from 'next/link';
import React from 'react';

export const DeleteFormEntityHeader = ({
  entity = 'author',
}: {
  entity: string;
}) => {
  return (
    <h3 className="mb-6 font-heading text-2xl text-forma-text">
      Delete &quot;{entity}&quot; content item |{' '}
      <Link
        href={`/${entity}`}
        className="text-forma-accent-text underline underline-offset-4"
      >
        Back to {entity} list
      </Link>
    </h3>
  );
};
