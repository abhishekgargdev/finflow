import type { Metadata } from 'next';
import { AdminJobsView } from '@/modules/admin/components';

export const metadata: Metadata = {
  title: 'Jobs & Crons — FinFlow Admin',
  robots: { index: false, follow: false },
};

export default function AdminJobsPage() {
  return <AdminJobsView />;
}
