import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DownloadsView } from '@/components/offline/DownloadsView';

export const metadata: Metadata = {
  title: 'Downloads',
  robots: { index: false },
};

/** Static, so the service worker can keep it for offline use. */
export default function DownloadsPage() {
  return (
    <Suspense>
      <DownloadsView />
    </Suspense>
  );
}
