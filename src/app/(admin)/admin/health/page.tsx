import type { Metadata } from 'next';
import { AdminHealthView } from '@/modules/admin/components';

export const metadata: Metadata = {
  title: 'System Health — FinFlow Admin',
  robots: { index: false, follow: false },
};

export default function AdminHealthPage() {
  return <AdminHealthView />;
}
