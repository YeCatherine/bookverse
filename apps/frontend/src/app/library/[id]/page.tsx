import type { Metadata } from 'next';
import { SignedInOnly } from '@/components/account/SignedInOnly';
import { ReadingListView } from '@/components/library/ReadingListView';

export const metadata: Metadata = { title: 'Reading list · BookVerse' };

export default async function ReadingListPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <SignedInOnly title="Reading list">
      <ReadingListView id={id} />
    </SignedInOnly>
  );
}
