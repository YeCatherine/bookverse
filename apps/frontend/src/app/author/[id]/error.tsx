'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { startTransition } from 'react';
import { Button } from '@forma/ui';

/** Shown when the API fails while rendering an author (not for 404s). */
export default function AuthorError({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="font-heading text-3xl text-forma-text">
        This author could not be loaded
      </h1>
      <p role="alert" className="mt-4 text-forma-danger">
        The catalogue is not answering right now. Try again in a moment.
      </p>
      <Button
        variant="secondary"
        className="mt-3"
        onPress={() =>
          // Re-render on the server, then retry the client boundary.
          startTransition(() => {
            router.refresh();
            reset();
          })
        }
      >
        Try again
      </Button>
      <Link
        href="/author"
        className="mt-2 block min-h-11 text-forma-accent-text underline underline-offset-4"
      >
        Browse all authors
      </Link>
    </div>
  );
}
