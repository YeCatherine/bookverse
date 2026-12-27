'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAccount } from '@/components/account/AccountProvider';
import { SearchCommand } from '@/components/SearchCommand';

const links = [
  { href: '/', text: 'Discover' },
  { href: '/book', text: 'Books' },
  { href: '/author', text: 'Authors' },
  { href: '/search', text: 'Search' },
  { href: '/downloads', text: 'Downloads' },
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

const accountLinkClass =
  'flex min-h-11 items-center py-3 text-base text-forma-text underline-offset-4 hover:text-forma-accent-text hover:underline sm:text-lg';

/** Sign-in link, or the reader's library and a sign-out button. */
const AccountNav = ({ pathname }: { pathname: string }) => {
  const { status, account, signOut } = useAccount();
  const router = useRouter();
  // Hold the place of "Sign in" while the session is checked, so the header
  // (two rows on phones) does not grow and push the page.
  if (status === 'loading') {
    return (
      <span aria-hidden="true" className={`${accountLinkClass} invisible`}>
        Sign in
      </span>
    );
  }
  if (status === 'signed-out') {
    return (
      <Link
        href="/signin"
        aria-current={pathname === '/signin' ? 'page' : undefined}
        className={accountLinkClass}
      >
        Sign in
      </Link>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-x-4 sm:gap-x-6">
      <Link
        href="/library"
        aria-current={isCurrent(pathname, '/library') ? 'page' : undefined}
        className={accountLinkClass}
      >
        Your library
      </Link>
      <button
        type="button"
        className={accountLinkClass}
        onClick={async () => {
          try {
            await signOut();
            router.push('/');
          } catch {
            // Still signed in (the API kept the session): stay put.
          }
        }}
      >
        Sign out<span className="sr-only"> {account.displayName}</span>
      </button>
    </div>
  );
};

const Nav = () => {
  const pathname = usePathname() ?? '/';
  return (
    <header className="border-b border-t-2 border-b-forma-border border-t-[#c9a45c] bg-forma-surface">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-8 px-4">
        <Link
          href="/"
          className="flex min-h-11 items-center gap-2 font-heading text-2xl text-forma-text"
        >
          <BookMark />
          BookVerse
        </Link>
        {/* On phones the links take the second row, under the wordmark and search. */}
        <nav
          aria-label="Main"
          className="order-last w-full lg:order-none lg:w-auto"
        >
          <ul className="flex flex-wrap justify-between gap-x-2 sm:justify-start sm:gap-x-6">
            {links.map((link) => {
              const current = isCurrent(pathname, link.href);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={current ? 'page' : undefined}
                    className={`flex min-h-11 items-center border-b-2 py-3 text-[0.9375rem] transition-colors duration-forma sm:text-lg ${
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
        <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-2 py-1 sm:gap-x-6 sm:py-2">
          <SearchCommand />
          <AccountNav pathname={pathname} />
        </div>
      </div>
    </header>
  );
};

export default Nav;
