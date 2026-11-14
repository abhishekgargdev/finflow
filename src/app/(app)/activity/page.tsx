import type { Metadata } from 'next';
import { ActivityWorkspace } from '@/modules/activity/components';

export const metadata: Metadata = {
  title: 'Activity Log | FinFlow',
  description: 'Audit trail of every create, update, delete, restore, import, export, and login event.',
};

export default function ActivityPage() {
  return <ActivityWorkspace />;
}
