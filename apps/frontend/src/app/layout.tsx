import type { Metadata, Viewport } from 'next';
import './tailwind-base.css';
// The brand typeface the Forma tokens name, served from this site.
import '@fontsource/source-serif-4/400.css';
import '@fontsource/source-serif-4/400-italic.css';
import '@fontsource/source-serif-4/600.css';
import '@forma/ui/tokens.css';
import '@forma/ui/styles.css';
import './globals.css';
import { preconnect } from 'react-dom';
import { FormaProvider } from '@forma/ui';
import { API_BASE_URL } from '@/lib/api';
import { SITE_URL } from '@/lib/server-api';
import Nav from '@/components/Nav';
import { AccountProvider } from '@/components/account/AccountProvider';
import { ServiceWorker } from '@/components/offline/ServiceWorker';
import { StartAtTop } from '@/components/StartAtTop';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'BookVerse', template: '%s · BookVerse' },
  description:
    'Discover books, follow their authors and keep your own reading lists.',
  applicationName: 'BookVerse',
  appleWebApp: { capable: true, title: 'BookVerse', statusBarStyle: 'default' },
  icons: { apple: '/icons/apple-touch-icon.png' },
};

export const viewport: Viewport = { themeColor: '#741529' };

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
            {/* First stop for keyboard users: past the navigation (2.4.1). */}
            <a href="#main" className="skip-link">
              Skip to content
            </a>
            <ServiceWorker />
            <StartAtTop />
            <Nav />
            <main id="main" tabIndex={-1} className="focus:outline-none">
              {children}
            </main>
          </AccountProvider>
        </FormaProvider>
      </body>
    </html>
  );
}
