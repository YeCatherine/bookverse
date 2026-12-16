import type { Metadata } from 'next';
import './tailwind-base.css';
import '@forma/ui/tokens.css';
import '@forma/ui/styles.css';
import './globals.css';
import { preconnect } from 'react-dom';
import { FormaProvider } from '@forma/ui';
import { API_BASE_URL } from '@/lib/api';
import { SITE_URL } from '@/lib/server-api';
import Nav from '@/components/Nav';
import { AccountProvider } from '@/components/account/AccountProvider';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'BookVerse', template: '%s · BookVerse' },
  description:
    'Discover books, follow their authors and keep your own reading lists.',
  applicationName: 'BookVerse',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Covers and data come from the API origin: open that connection early.
  preconnect(API_BASE_URL, { crossOrigin: 'use-credentials' });
  return (
    // The brand attribute on <html> themes the page background too; the
    // provider gives Forma components (dialogs, toasts) the same brand.
    <html lang="en" data-forma-brand="bookverse">
      <body>
        <FormaProvider brand="bookverse" className="min-h-screen">
          <AccountProvider>
            <Nav />
            <main>{children}</main>
          </AccountProvider>
        </FormaProvider>
      </body>
    </html>
  );
}
