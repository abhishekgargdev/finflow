import type { Metadata } from 'next';
import { SharedReportView } from '@/modules/reports/components';

export const metadata: Metadata = {
  title: 'Shared Financial Report — FinFlow',
  description: 'Read-only expiring financial report shared securely from FinFlow.',
  robots: { index: false, follow: false },
};

export default async function SharedReportPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <SharedReportView token={token} />;
}
