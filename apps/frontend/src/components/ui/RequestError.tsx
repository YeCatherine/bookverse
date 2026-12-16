import Link from 'next/link';
import React from 'react';

/**
 * Announces a failed request; optionally links back to the list.
 * Forma's danger and accent-text tokens keep at least 4.5:1 contrast on the
 * canvas in both colour schemes.
 */
export const RequestError = ({
  message,
  entity,
}: {
  message: string;
  entity?: string;
}) => (
  <div className="mx-auto my-4 max-w-4xl px-4">
    <p role="alert" className="text-forma-danger">
      {message}
    </p>
    {entity && (
      <Link
        href={`/${entity}`}
        className="mt-2 inline-flex min-h-11 items-center text-forma-accent-text underline underline-offset-4"
      >
        Back to {entity} list
      </Link>
    )}
  </div>
);
