import Link from 'next/link';

/** Answered with HTTP 404 for an unknown or malformed book id. */
export default function BookNotFound() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="font-heading text-3xl text-forma-text">Book not found.</h1>
      <p className="mt-4">
        It may have been removed, or the link may be mistyped.
      </p>
      <Link
        href="/book"
        className="mt-2 inline-flex min-h-11 items-center text-forma-accent-text underline underline-offset-4"
      >
        Browse all books
      </Link>
    </div>
  );
}
