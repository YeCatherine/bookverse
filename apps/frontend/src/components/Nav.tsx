'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const links = [
  { href: '/', text: 'Discover' },
  { href: '/book', text: 'Books' },
  { href: '/author', text: 'Authors' },
];

/** True when `pathname` is the section `href` or a page inside it. */
function isCurrent(pathname: string, href: string): boolean {
  return href === '/'
    ? pathname === '/'
    : pathname === href || pathname.startsWith(`${href}/`);
}

/** An open book, drawn in the accent colour beside the wordmark. */
const BookMark = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 32 24"
    className="h-6 w-8 fill-current text-forma-accent-text"
  >
    <path d="M15 4C11 1.5 6 1 1 2v19c5-1 10-.5 14 2V4zm2 0v19c4-2.5 9-3 14-2V2c-5-1-10-.5-14 2z" />
  </svg>
);

const Nav = () => {
  const pathname = usePathname() ?? '/';
  return (
    <header className="border-b border-forma-border bg-forma-surface">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-8 px-4">
        <Link
          href="/"
          className="flex min-h-11 items-center gap-2 font-heading text-2xl text-forma-text"
        >
          <BookMark />
          BookVerse
        </Link>
        <nav aria-label="Main">
          <ul className="flex gap-6">
            {links.map((link) => {
              const current = isCurrent(pathname, link.href);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={current ? 'page' : undefined}
                    className={`flex min-h-11 items-center border-b-2 py-3 text-lg transition-colors duration-forma ${
                      current
                        ? 'border-forma-accent-text text-forma-accent-text'
                        : 'border-transparent text-forma-text hover:text-forma-accent-text'
                    }`}
                  >
                    {link.text}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
};

export default Nav;
