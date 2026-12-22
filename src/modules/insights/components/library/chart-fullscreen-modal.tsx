'use client';

import {
  Check,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Image as ImageIcon,
  Pin,
  Share2,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ErrorState } from '@/components/common/error-state';
import { ChartCardSkeleton } from '@/components/skeletons';
import { Button } from '@/components/ui/button';
import { DropdownMenu, type DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import {
  CHART_DATE_PRESETS,
  CHART_TYPE_REGISTRY,
  DATA_SOURCE_REGISTRY,
  type ChartDatePreset,
} from '@/constants/insights';
import { API_ROUTES, ROUTES } from '@/constants/routes';
import {
  ChartRenderer,
  copyChartImageToClipboard,
  downloadChartPng,
  downloadChartSvgClient,
} from '@/modules/insights/components/charts';
import { DrillDownDrawer } from '@/modules/insights/components/drill-down-drawer';
import {
  useAddDashboardWidgetMutation,
  useAiExplainChartMutation,
  useCreateChartShareMutation,
  useDrillDownMutation,
  useExecuteChartQuery,
} from '@/modules/insights/hooks';
import type {
  ChartDefinitionDTO,
  DashboardLayoutDTO,
  DrillDownResultDTO,
} from '@/modules/insights/schema';

interface ChartFullscreenModalProps {
  chart: ChartDefinitionDTO | null;
  dashboards: DashboardLayoutDTO[];
  onClose: () => void;
}

const DATE_PRESET_OPTIONS = CHART_DATE_PRESETS.filter((p) => p !== 'custom').map((preset) => ({
  value: preset,
  label: preset.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
}));

const COMPARE_OPTIONS = [
  { value: 'none', label: 'No comparison' },
  { value: 'previous_period', label: 'vs Previous period' },
  { value: 'previous_year', label: 'vs Previous year' },
];

/**
 * Full-screen interactive chart viewer with live date-range & comparison switching,
 * point-click drill-down, multi-format exports (PNG/SVG/PDF/CSV/Excel/clipboard),
 * expiring read-only share links, AI explanation, and dashboard pinning.
 */
export function ChartFullscreenModal({ chart, dashboards, onClose }: ChartFullscreenModalProps) {
  const { toast } = useToast();
  const chartContainerRef = useRef<HTMLDivElement | null>(null);

  const [presetOverride, setPresetOverride] = useState<ChartDatePreset | null>(null);
  const [compareOverride, setCompareOverride] = useState<
    'none' | 'previous_period' | 'previous_year' | null
  >(null);
  const [drillOpen, setDrillOpen] = useState(false);
  const [drillData, setDrillData] = useState<DrillDownResultDTO | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);
  const [aiExplanation, setAiExplanation] = useState<{ text: string; disclaimer?: string } | null>(
    null,
  );

  const activePreset = presetOverride ?? chart?.dateRange.preset ?? '6m';
  const activeCompare = compareOverride ?? chart?.comparison ?? 'none';

  const queryPayload = useMemo(() => {
    if (!chart) return null;
    return {
      chartId: chart.id,
      dateRangeOverride: {
        preset: activePreset,
        from: chart.dateRange.from,
        to: chart.dateRange.to,
      },
      definition:
        activeCompare !== chart.comparison
          ? {
              name: chart.name,
              description: chart.description,
              source: chart.source,
              chartType: chart.chartType,
              dimensions: chart.dimensions,
              metrics: chart.metrics,
              groupBy: chart.groupBy,
              timeGrain: chart.timeGrain,
              dateRange: {
                preset: activePreset,
                from: chart.dateRange.from,
                to: chart.dateRange.to,
              },
              filters: chart.filters,
              sort: chart.sort,
              limit: chart.limit,
              comparison: activeCompare,
              calculatedFields: chart.calculatedFields,
              options: chart.options,
              tags: chart.tags,
              isFavorite: chart.isFavorite,
            }
          : undefined,
    };
  }, [chart, activePreset, activeCompare]);

  const query = useExecuteChartQuery(queryPayload, { enabled: Boolean(chart) });
  const drillMutation = useDrillDownMutation();
  const shareMutation = useCreateChartShareMutation();
  const explainMutation = useAiExplainChartMutation();
  const pinMutation = useAddDashboardWidgetMutation();

  const handlePointClick = useCallback(
    async (dimensionKey: string, value: string) => {
      if (!chart) return;
      setDrillOpen(true);
      setDrillData(null);
      try {
        const res = await drillMutation.mutateAsync({
          chartId: chart.id,
          dateRangeOverride: { preset: activePreset },
          drillDown: { dimensionKey, dimensionValue: value, limit: 50 },
        });
        setDrillData(res);
      } catch {
        setDrillOpen(false);
      }
    },
    [chart, activePreset, drillMutation],
  );

  const handleServerExport = useCallback(
    (format: 'pdf' | 'csv' | 'xlsx' | 'svg') => {
      if (!chart) return;
      const url = `${API_ROUTES.INSIGHTS_CHARTS}/${chart.id}/export?format=${format}`;
      const a = document.createElement('a');
      a.href = url;
      a.download = `${chart.name}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast({ variant: 'success', title: `Exporting ${format.toUpperCase()}...` });
    },
    [chart, toast],
  );

  const handleCreateShare = useCallback(async () => {
    if (!chart) return;
    const res = await shareMutation.mutateAsync({ chartId: chart.id, expiresInDays: 7 });
    const fullUrl =
      typeof window !== 'undefined' ? `${window.location.origin}${res.shareUrl}` : res.shareUrl;
    setShareUrl(fullUrl);
  }, [chart, shareMutation]);

  const handleCopyShare = useCallback(async () => {
    if (!shareUrl || !navigator.clipboard) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopiedShare(true);
    toast({ variant: 'success', title: 'Share link copied' });
    window.setTimeout(() => setCopiedShare(false), 2000);
  }, [shareUrl, toast]);

  const handleExplain = useCallback(async () => {
    if (!chart || !query.data) return;
    const res = await explainMutation.mutateAsync({
      chartName: chart.name,
      source: chart.source,
      chartType: chart.chartType,
      currency: query.data.currency,
      periodLabel: query.data.period.label,
      summary: query.data.totals,
      rows: query.data.rows.slice(0, 30),
    });
    setAiExplanation({ text: res.explanation, disclaimer: res.disclaimer });
  }, [chart, query.data, explainMutation]);

  if (!chart) return null;

  const sourceMeta = DATA_SOURCE_REGISTRY[chart.source];
  const typeMeta = CHART_TYPE_REGISTRY[chart.chartType];

  const exportItems: DropdownMenuItem[] = [
    {
      id: 'png',
      label: 'Download PNG image',
      icon: <ImageIcon className="h-3.5 w-3.5" />,
      onSelect: () => {
        void downloadChartPng(chartContainerRef.current, chart.name).then((ok) => {
          toast({
            variant: ok ? 'success' : 'error',
            title: ok ? 'PNG downloaded' : 'No SVG chart to rasterize',
          });
        });
      },
    },
    {
      id: 'clipboard',
      label: 'Copy image to clipboard',
      icon: <Copy className="h-3.5 w-3.5" />,
      onSelect: () => {
        void copyChartImageToClipboard(chartContainerRef.current).then((ok) => {
          toast({
            variant: ok ? 'success' : 'info',
            title: ok
              ? 'Chart copied to clipboard'
              : 'Clipboard image copy unavailable in this browser',
          });
        });
      },
    },
    {
      id: 'svg',
      label: 'Download SVG vector',
      icon: <Download className="h-3.5 w-3.5" />,
      onSelect: () => {
        const ok = downloadChartSvgClient(chartContainerRef.current, chart.name);
        if (!ok) handleServerExport('svg');
      },
    },
    {
      id: 'pdf',
      label: 'Export PDF report',
      icon: <Download className="h-3.5 w-3.5" />,
      dividerBefore: true,
      onSelect: () => handleServerExport('pdf'),
    },
    {
      id: 'xlsx',
      label: 'Export Excel (.xlsx)',
      icon: <Download className="h-3.5 w-3.5" />,
      onSelect: () => handleServerExport('xlsx'),
    },
    {
      id: 'csv',
      label: 'Export CSV data',
      icon: <Download className="h-3.5 w-3.5" />,
      onSelect: () => handleServerExport('csv'),
    },
  ];

  const pinItems: DropdownMenuItem[] = dashboards.map((dash) => ({
    id: dash.id,
    label: `Pin to ${dash.name}`,
    icon: <Pin className="h-3.5 w-3.5" />,
    onSelect: () =>
      pinMutation.mutate({
        dashboardId: dash.id,
        widget: {
          kind: 'custom',
          refId: chart.id,
          w: chart.chartType === 'kpi_card' ? 4 : 6,
          h: chart.chartType === 'kpi_card' ? 2 : 4,
          rangeMode: 'inherit',
          refreshSeconds: 0,
        },
      }),
  }));

  return (
    <>
      <Modal
        open={Boolean(chart)}
        onClose={() => {
          setPresetOverride(null);
          setCompareOverride(null);
          setShareUrl(null);
          setAiExplanation(null);
          onClose();
        }}
        title={chart.name}
        description={`${sourceMeta.label} · ${typeMeta.label} · v${chart.version}${chart.description ? ` — ${chart.description}` : ''}`}
        size="lg"
        className="max-w-5xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-40">
                <Select
                  aria-label="Date range"
                  value={activePreset}
                  onChange={(e) => setPresetOverride(e.target.value as ChartDatePreset)}
                  options={DATE_PRESET_OPTIONS}
                />
              </div>
              <div className="w-44">
                <Select
                  aria-label="Period comparison"
                  value={activeCompare}
                  onChange={(e) =>
                    setCompareOverride(
                      e.target.value as 'none' | 'previous_period' | 'previous_year',
                    )
                  }
                  options={COMPARE_OPTIONS}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                loading={explainMutation.isPending}
                disabled={!query.data}
                onClick={() => void handleExplain()}
              >
                <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                Explain
              </Button>

              <Button
                variant="secondary"
                size="sm"
                loading={shareMutation.isPending}
                onClick={() => void handleCreateShare()}
              >
                <Share2 className="mr-1.5 h-3.5 w-3.5" />
                Share
              </Button>

              {pinItems.length > 0 ? (
                <DropdownMenu
                  label="Pin to dashboard"
                  items={pinItems}
                  trigger={
                    <Button variant="secondary" size="sm" loading={pinMutation.isPending}>
                      <Pin className="mr-1.5 h-3.5 w-3.5" />
                      Pin
                    </Button>
                  }
                />
              ) : null}

              <DropdownMenu
                label="Export chart"
                items={exportItems}
                trigger={
                  <Button variant="secondary" size="sm">
                    <Download className="mr-1.5 h-3.5 w-3.5" />
                    Export
                  </Button>
                }
              />

              <Link href={`${ROUTES.INSIGHTS}/${chart.id}/edit`}>
                <Button variant="primary" size="sm">
                  <Edit3 className="mr-1.5 h-3.5 w-3.5" />
                  Edit
                </Button>
              </Link>
            </div>
          </div>

          {shareUrl ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent-soft/20 px-3.5 py-2.5 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span className="truncate font-mono text-fg">{shareUrl}</span>
              </div>
              <Button variant="ghost" size="sm" onClick={() => void handleCopyShare()}>
                {copiedShare ? (
                  <Check className="mr-1 h-3.5 w-3.5" />
                ) : (
                  <Copy className="mr-1 h-3.5 w-3.5" />
                )}
                {copiedShare ? 'Copied' : 'Copy 7-day link'}
              </Button>
            </div>
          ) : null}

          <div
            ref={chartContainerRef}
            className="min-h-[380px] rounded-2xl border border-line bg-surface-subtle/30 p-4"
          >
            {query.isPending ? (
              <ChartCardSkeleton className="h-96 border-0 bg-transparent p-0" />
            ) : query.isError ? (
              <ErrorState
                title="Could not execute chart query"
                message={query.error instanceof Error ? query.error.message : 'Please try again.'}
                onRetry={() => void query.refetch()}
              />
            ) : query.data ? (
              <ChartRenderer
                result={query.data}
                options={chart.options}
                heightClass="h-96"
                onPointClick={(dimKey, value) => void handlePointClick(dimKey, value)}
              />
            ) : null}
          </div>

          {aiExplanation ? (
            <div className="space-y-2 rounded-xl border border-accent/30 bg-surface-subtle/60 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-accent">
                <Sparkles className="h-3.5 w-3.5" />
                <span>AI Narrative Summary</span>
              </div>
              <p className="text-sm leading-relaxed whitespace-pre-line text-fg-secondary">
                {aiExplanation.text}
              </p>
              {aiExplanation.disclaimer ? (
                <p className="border-t border-line pt-2 text-[11px] text-fg-muted">
                  {aiExplanation.disclaimer}
                </p>
              ) : null}
            </div>
          ) : null}

          <p className="text-xs text-fg-muted">
            Tip: Click any bar, slice, or point in the chart to inspect its underlying transactions.
          </p>
        </div>
      </Modal>

      <DrillDownDrawer
        open={drillOpen}
        onClose={() => setDrillOpen(false)}
        loading={drillMutation.isPending}
        data={drillData}
      />
    </>
  );
}
