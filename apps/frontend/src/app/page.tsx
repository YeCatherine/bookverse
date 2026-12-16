import Link from 'next/link';

const sections = [
  {
    href: '/book',
    title: 'Books',
    description: 'Browse the catalogue and open a book to start reading.',
  },
  {
    href: '/author',
    title: 'Authors',
    description: 'Meet the writers behind every title on the shelf.',
  },
];

export default function Home() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-12">
      <p className="text-sm font-semibold uppercase tracking-widest text-forma-accent-text">
        Discover
      </p>
      <h1 className="mt-2 font-heading text-4xl text-forma-text sm:text-5xl">
        Find your next book
      </h1>
      <ul className="mt-8 grid gap-6 sm:grid-cols-2">
        {sections.map((section) => (
          <li key={section.href}>
            <Link
              href={section.href}
              className="group block rounded-card border border-forma-border bg-forma-surface p-6 transition-shadow duration-forma hover:shadow-md"
            >
              <h2 className="font-heading text-2xl text-forma-text">
                {section.title}{' '}
                <span
                  aria-hidden="true"
                  className="inline-block text-forma-accent-text transition-transform duration-forma group-hover:translate-x-1 motion-reduce:transform-none"
                >
                  →
                </span>
              </h2>
              <p className="mt-2 text-forma-muted">{section.description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
