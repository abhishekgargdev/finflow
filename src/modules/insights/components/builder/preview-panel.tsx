'use client';

import { AlertTriangle, Sparkles } from 'lucide-react';
import { useState } from 'react';
import Markdown from 'react-markdown';
import { ChartCard } from '@/components/common/chart-card';
import { Button } from '@/components/ui/button';
import { ChartRenderer } from '@/modules/insights/components/charts';
import { DrillDownDrawer } from '@/modules/insights/components/drill-down-drawer';
import {
  useAiExplainChartMutation,
  useDrillDownMutation,
  useExecuteChartQuery,
} from '@/modules/insights/hooks';
import type { ChartDefinitionInput, DrillDownResultDTO } from '@/modules/insights/schema';

interface PreviewPanelProps {
  definition: ChartDefinitionInput;
  debouncedDefinition: ChartDefinitionInput;
  validationErrors: string[];
}

export function PreviewPanel({
  definition,
  debouncedDefinition,
  validationErrors,
}: PreviewPanelProps) {
  const [explanation, setExplanation] = useState<string | null>(null);
  const [drillOpen, setDrillOpen] = useState(false);
  const [drillData, setDrillData] = useState<DrillDownResultDTO | null>(null);

  const query = useExecuteChartQuery(
    validationErrors.length === 0 ? { definition: debouncedDefinition } : null,
    { enabled: validationErrors.length === 0 },
  );
  const explainMutation = useAiExplainChartMutation();
  const drillMutation = useDrillDownMutation();

  const handleExplain = () => {
    if (!query.data) return;
    explainMutation.mutate(
      {
        chartName: definition.name || 'Custom Chart',
        source: query.data.source,
        chartType: query.data.chartType,
        currency: query.data.currency,
        periodLabel: query.data.period.label,
        summary: query.data.totals,
        rows: query.data.rows.slice(0, 30),
      },
      {
        onSuccess: (res) => setExplanation(res.explanation),
      },
    );
  };

  const handlePointClick = (dimKey: string, _label: string, rawValue?: string) => {
    setDrillOpen(true);
    setDrillData(null);
    drillMutation.mutate(
      {
        definition: debouncedDefinition,
        drillDown: {
          dimensionKey: dimKey,
          dimensionValue: rawValue ?? _label,
          limit: 50,
        },
      },
      {
        onSuccess: (res) => setDrillData(res),
      },
    );
  };

  return (
    <div className="space-y-4 xl:sticky xl:top-20">
      {validationErrors.length > 0 ? (
        <div
          role="alert"
          className="rounded-2xl border border-warning/40 bg-warning/10 p-4 space-y-1.5 text-xs"
        >
          <p className="font-semibold text-fg flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 text-warning" />
            Configuration needs adjustment
          </p>
          <ul className="list-disc pl-5 space-y-0.5 text-fg-secondary">
            {validationErrors.slice(0, 4).map((msg, i) => (
              <li key={i}>{msg}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <ChartCard
        title={definition.name || 'Live Preview'}
        description={
          query.data
            ? `${query.data.rowCount} buckets · ${query.data.period.label}${query.data.cached ? ' · cached' : ''}`
            : 'Updates automatically as you configure fields'
        }
        loading={query.isLoading}
        error={query.isError ? (query.error instanceof Error ? query.error.message : 'Query failed') : null}
        onRetry={() => void query.refetch()}
        isEmpty={Boolean(query.data && query.data.rows.length === 0)}
        emptyMessage="No records match these filters. Try widening the date range or clearing a filter."
        heightClass="min-h-[320px]"
        action={
          <Button
            size="sm"
            variant="secondary"
            loading={explainMutation.isPending}
            disabled={!query.data || query.data.rows.length === 0}
            leftIcon={<Sparkles className="h-3.5 w-3.5" />}
            onClick={handleExplain}
          >
            Explain
          </Button>
        }
      >
        {query.data ? (
          <ChartRenderer
            result={query.data}
            options={definition.options}
            heightClass="h-80"
            onPointClick={handlePointClick}
          />
        ) : null}
      </ChartCard>

      {explanation ? (
        <div className="rounded-2xl border border-line bg-surface p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-fg flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              AI Chart Explanation
            </h3>
            <button
              type="button"
              onClick={() => setExplanation(null)}
              className="text-xs text-fg-muted hover:text-fg cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          <div className="prose prose-sm dark:prose-invert max-w-none text-xs leading-relaxed text-fg-secondary">
            <Markdown>{explanation}</Markdown>
          </div>
        </div>
      ) : null}

      <DrillDownDrawer
        open={drillOpen}
        onClose={() => setDrillOpen(false)}
        loading={drillMutation.isPending}
        data={drillData}
      />
    </div>
  );
}
