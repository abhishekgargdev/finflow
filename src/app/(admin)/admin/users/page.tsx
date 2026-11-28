import type { Metadata } from 'next';
import { AdminUsersView } from '@/modules/admin/components';

export const metadata: Metadata = {
  title: 'Users — FinFlow Admin',
  robots: { index: false, follow: false },
};

export default function AdminUsersPage() {
  return <AdminUsersView />;
}
