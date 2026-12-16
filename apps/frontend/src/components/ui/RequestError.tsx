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
  retrying = false,
  failures = 1,
}: {
  message: string;
  entity?: string;
  /** Shows a "Try again" button that calls this. */
  onRetry?: () => void;
  /** A retry is running: the button shows it is busy. */
  retrying?: boolean;
  /**
   * Failed attempts so far. After a failed retry the alert is replaced (a
   * new live region is announced again, an unchanged one is not) and says
   * the request is still failing; the button keeps focus.
   */
  failures?: number;
}) => (
  <div className="mx-auto my-4 max-w-4xl px-4">
    <p key={failures} role="alert" className="text-forma-danger">
      {message}
      {failures > 1 && ` Still unavailable after ${failures} tries.`}
    </p>
    {onRetry && (
      <Button
        variant="secondary"
        onPress={onRetry}
        loading={retrying}
        className="mt-3"
      >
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
