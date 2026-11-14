import type { Metadata } from 'next';
import { TrashWorkspace } from '@/modules/trash/components';

export const metadata: Metadata = {
  title: 'Trash & Recycle Bin | FinFlow',
  description: 'Restore soft-deleted records with balance consistency or permanently purge items.',
};

export default function TrashPage() {
  return <TrashWorkspace />;
}
