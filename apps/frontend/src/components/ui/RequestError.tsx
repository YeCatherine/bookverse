import Link from 'next/link';
import React from 'react';

/** Announces a failed request; optionally links back to the list. */
export const RequestError = ({
  message,
  entity,
}: {
  message: string;
  entity?: string;
}) => (
  <div className="my-4">
    <p role="alert" className="text-red-700">
      {message}
    </p>
    {entity && (
      <Link href={`/${entity}`} className="text-blue-700 underline">
        Back to {entity} list
      </Link>
    )}
  </div>
);
