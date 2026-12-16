import Link from 'next/link';

/** Any address that matches no page; answered with HTTP 404. */
export default function NotFound() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="font-heading text-3xl text-forma-text">Page not found.</h1>
      <p className="mt-4">The link may be mistyped, or the page has moved.</p>
      <Link
        href="/"
        className="mt-2 inline-flex min-h-11 items-center text-forma-accent-text underline underline-offset-4"
      >
        Go to Discover
      </Link>
    </div>
  );
}
