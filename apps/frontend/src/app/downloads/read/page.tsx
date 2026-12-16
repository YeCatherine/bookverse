import type { Metadata } from 'next';
import { Suspense } from 'react';
import { OfflineReader } from '@/components/offline/OfflineReader';

export const metadata: Metadata = {
  title: 'Offline reading',
  robots: { index: false },
};

/** One static page for every downloaded book (the book is in the query). */
export default function OfflineReadPage() {
  return (
    <Suspense>
      <OfflineReader />
    </Suspense>
  );
}
