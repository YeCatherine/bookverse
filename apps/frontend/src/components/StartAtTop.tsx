'use client';
import { usePathname } from 'next/navigation';
import { useLayoutEffect, useRef } from 'react';

/**
 * Opens every new page at its top. The router skips this when the top of the
 * new page is already on screen, which a short scroll is enough to cause, and
 * the page then opens with its heading cut off. Back and forward keep the
 * place the browser restores, and a #hash keeps its target.
 */
export function StartAtTop() {
  const pathname = usePathname();
  const shown = useRef(pathname);
  const returnedTo = useRef<string | null>(null);

  useLayoutEffect(() => {
    const onPopState = () => (returnedTo.current = window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useLayoutEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    const returned = returnedTo.current === pathname;
    returnedTo.current = null;
    if (!returned && !window.location.hash)
      window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);

  return null;
}
