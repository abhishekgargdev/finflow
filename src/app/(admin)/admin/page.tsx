import type { Metadata } from 'next';
import { AdminOverviewView } from '@/modules/admin/components';

export const metadata: Metadata = {
  title: 'Admin Overview — FinFlow',
  robots: { index: false, follow: false },
};

export default function AdminOverviewPage() {
  return <AdminOverviewView />;
}
