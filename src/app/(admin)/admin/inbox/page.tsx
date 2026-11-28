import type { Metadata } from 'next';
import { AdminInboxView } from '@/modules/admin/components';

export const metadata: Metadata = {
  title: 'Inbox — FinFlow Admin',
  robots: { index: false, follow: false },
};

export default function AdminInboxPage() {
  return <AdminInboxView />;
}
