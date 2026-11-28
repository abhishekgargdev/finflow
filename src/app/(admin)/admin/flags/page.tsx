import type { Metadata } from 'next';
import { AdminFlagsView } from '@/modules/admin/components';

export const metadata: Metadata = {
  title: 'Feature Flags — FinFlow Admin',
  robots: { index: false, follow: false },
};

export default function AdminFlagsPage() {
  return <AdminFlagsView />;
}
