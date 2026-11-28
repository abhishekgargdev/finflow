import type { Metadata } from 'next';
import { AdminAiView } from '@/modules/admin/components';

export const metadata: Metadata = {
  title: 'AI Usage — FinFlow Admin',
  robots: { index: false, follow: false },
};

export default function AdminAiPage() {
  return <AdminAiView />;
}
