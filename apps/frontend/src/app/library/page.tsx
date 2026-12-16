import type { Metadata } from 'next';
import { SignedInOnly } from '@/components/account/SignedInOnly';
import { LibraryLists } from '@/components/library/LibraryLists';

export const metadata: Metadata = { title: 'Your library · BookVerse' };

export default function LibraryPage() {
  return (
    <SignedInOnly title="Your library">
      <LibraryLists />
    </SignedInOnly>
  );
}
