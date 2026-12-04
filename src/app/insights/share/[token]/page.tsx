import type { Metadata } from 'next';
import { SharedChartView } from '@/modules/insights/components/shared-chart-view';

export const metadata: Metadata = {
  title: 'Shared Insight — FinFlow',
  description: 'Read-only shared financial insight from FinFlow Insights Studio.',
};

export default async function SharedInsightPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <SharedChartView token={token} />;
}
