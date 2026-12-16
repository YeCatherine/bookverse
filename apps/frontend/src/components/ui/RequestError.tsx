import Link from 'next/link';
import React from 'react';
import { Button } from '@forma/ui';

/**
 * Announces a failed request; optionally offers a retry and a link back to
 * the list.
 * Forma's danger and accent-text tokens keep at least 4.5:1 contrast on the
 * canvas in both colour schemes.
 */
export const RequestError = ({
  message,
  entity,
  onRetry,
}: {
  message: string;
  entity?: string;
  /** Shows a "Try again" button that calls this. */
  onRetry?: () => void;
}) => (
  <div className="mx-auto my-4 max-w-4xl px-4">
    <p role="alert" className="text-forma-danger">
      {message}
    </p>
    {onRetry && (
      <Button variant="secondary" onPress={onRetry} className="mt-3">
        Try again
      </Button>
    )}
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
