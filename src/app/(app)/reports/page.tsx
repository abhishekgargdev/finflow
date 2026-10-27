import type { Metadata } from 'next';
import { ReportsWorkspace } from '@/modules/reports/components';

export const metadata: Metadata = {
  title: 'Reports & Analytics',
  description:
    'Prebuilt financial statements, custom report builder, period comparisons, tax helper, and PDF/Excel/CSV exports.',
};

export default function ReportsPage() {
  return <ReportsWorkspace />;
}
