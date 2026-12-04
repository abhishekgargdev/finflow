'use client';

import { useParams } from 'next/navigation';
import { ErrorState } from '@/components/common/error-state';
import { InsightsBuilderPageSkeleton } from '@/components/skeletons';
import { ChartBuilderWorkspace } from '@/modules/insights/components/builder/chart-builder-workspace';
import { useChartDetailQuery } from '@/modules/insights/hooks';

export default function EditInsightChartPage() {
  const params = useParams<{ id: string }>();
  const chartId = params?.id ?? '';
  const query = useChartDetailQuery(chartId);

  if (query.isPending) return <InsightsBuilderPageSkeleton />;
  if (query.isError || !query.data) {
    return (
      <ErrorState
        title="Could not load chart"
        message={query.error instanceof Error ? query.error.message : 'Chart not found.'}
        onRetry={() => void query.refetch()}
      />
    );
  }

  return <ChartBuilderWorkspace existingChart={query.data} />;
}
