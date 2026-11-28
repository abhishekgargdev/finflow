import type { Metadata } from 'next';
import { AdminAnnouncementsView } from '@/modules/admin/components';

export const metadata: Metadata = {
  title: 'Announcements — FinFlow Admin',
  robots: { index: false, follow: false },
};

export default function AdminAnnouncementsPage() {
  return <AdminAnnouncementsView />;
}
