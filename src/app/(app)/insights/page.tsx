import type { Metadata } from 'next';
import { InsightsLibraryWorkspace } from '@/modules/insights/components/library';

export const metadata: Metadata = {
  title: 'Insights Studio — FinFlow',
  description:
    'Build custom charts, pivot tables, KPI cards, and multi-chart reports across all FinFlow financial modules.',
};

export default function InsightsPage() {
  return <InsightsLibraryWorkspace />;
}
