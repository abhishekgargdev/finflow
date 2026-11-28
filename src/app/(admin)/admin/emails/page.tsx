import type { Metadata } from 'next';
import { AdminEmailsView } from '@/modules/admin/components';

export const metadata: Metadata = {
  title: 'Email Logs — FinFlow Admin',
  robots: { index: false, follow: false },
};

export default function AdminEmailsPage() {
  return <AdminEmailsView />;
}
