import Link from 'next/link';
import React from 'react';

/**
 * Announces a failed request; optionally links back to the list.
 * Colours keep at least 4.5:1 contrast on the light page background
 * (white down to rgb(214, 219, 220)) and on the dark-mode black one.
 */
export const RequestError = ({
  message,
  entity,
}: {
  message: string;
  entity?: string;
}) => (
  <div className="my-4">
    <p role="alert" className="text-red-700 dark:text-red-400">
      {message}
    </p>
    {entity && (
      <Link
        href={`/${entity}`}
        className="text-blue-700 underline dark:text-blue-400"
      >
        Back to {entity} list
      </Link>
    )}
  </div>
);
