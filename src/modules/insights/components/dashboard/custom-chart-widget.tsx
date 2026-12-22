'use client';

import {
  Calendar,
  Download,
  Edit3,
  GripVertical,
  Maximize2,
  MoreHorizontal,
  PinOff,
  RefreshCw,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { Suspense, useCallback, useMemo, useState, type DragEvent } from 'react';
import { ErrorBoundary } from '@/components/common/error-boundary';
import { ErrorState } from '@/components/common/error-state';
import { ChartCardSkeleton } from '@/components/skeletons';
import { DropdownMenu, type DropdownMenuItem } from '@/components/ui/dropdown-menu';
import type { DashboardRange } from '@/constants/dashboard';
import {
  CHART_TYPE_REGISTRY,
  DATA_SOURCE_REGISTRY,
  type ChartDatePreset,
} from '@/constants/insights';
import { API_ROUTES, ROUTES } from '@/constants/routes';
import { staggerItem } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { ChartRenderer } from '@/modules/insights/components/charts';
import { DrillDownDrawer } from '@/modules/insights/components/drill-down-drawer';
import {
  useChartDetailQuery,
  useDrillDownMutation,
  useExecuteChartQuery,
} from '@/modules/insights/hooks';
import type {
  ChartDefinitionDTO,
  DashboardWidgetConfig,
  DrillDownResultDTO,
} from '@/modules/insights/schema';

interface CustomChartWidgetProps {
  widget: DashboardWidgetConfig;
  colSpanClass: string;
  dashboardRange: DashboardRange;
  dashboardFrom?: string;
  dashboardTo?: string;
  editMode: boolean;
  dragging: boolean;
  dragOver: boolean;
  onDragStart: (widgetId: string, event: DragEvent<HTMLDivElement>) => void;
  onDragOver: (widgetId: string) => void;
  onDrop: (widgetId: string) => void;
  onDragEnd: () => void;
  onResize: (widgetId: string, nextW: number) => void;
  onUpdateWidget: (
    widgetId: string,
    patch: Partial<Pick<DashboardWidgetConfig, 'rangeMode' | 'refreshSeconds' | 'titleOverride'>>,
  ) => void;
  onRemove: (widgetId: string) => void;
  onOpenFullscreen: (chart: ChartDefinitionDTO) => void;
}

function mapDashboardRangeToPreset(range: DashboardRange): ChartDatePreset {
  switch (range) {
    case 'this_month':
      return 'this_month';
    case 'last_month':
      return 'last_month';
    case '3m':
      return '3m';
    case '6m':
      return '6m';
    case 'ytd':
      return 'ytd';
    case 'custom':
      return 'custom';
    default:
      return 'this_month';
  }
}

/**
 * Dashboard widget that renders any saved custom ChartDefinition with independent
 * loading/error isolation, dashboard date-range inheritance, live refresh cadence,
 * point-click drill-down, resize controls, and quick actions menu.
 */
export function CustomChartWidget({
  widget,
  colSpanClass,
  dashboardRange,
  dashboardFrom,
  dashboardTo,
  editMode,
  dragging,
  dragOver,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onResize,
  onUpdateWidget,
  onRemove,
  onOpenFullscreen,
}: CustomChartWidgetProps) {
  const router = useRouter();
  const [drillOpen, setDrillOpen] = useState(false);
  const [drillData, setDrillData] = useState<DrillDownResultDTO | null>(null);

  const chartQuery = useChartDetailQuery(widget.refId);
  const chart = chartQuery.data ?? null;

  const dateRangeOverride = useMemo(() => {
    if (widget.rangeMode !== 'inherit') return undefined;
    const preset = mapDashboardRangeToPreset(dashboardRange);
    return {
      preset,
      from: preset === 'custom' ? dashboardFrom : undefined,
      to: preset === 'custom' ? dashboardTo : undefined,
    };
  }, [widget.rangeMode, dashboardRange, dashboardFrom, dashboardTo]);

  const dataQuery = useExecuteChartQuery(chart ? { chartId: chart.id, dateRangeOverride } : null, {
    enabled: Boolean(chart),
    refetchIntervalMs: widget.refreshSeconds > 0 ? widget.refreshSeconds * 1000 : undefined,
  });

  const drillMutation = useDrillDownMutation();

  const handlePointClick = useCallback(
    async (dimensionKey: string, value: string) => {
      if (!chart) return;
      setDrillOpen(true);
      setDrillData(null);
      try {
        const res = await drillMutation.mutateAsync({
          chartId: chart.id,
          dateRangeOverride,
          drillDown: { dimensionKey, dimensionValue: value, limit: 50 },
        });
        setDrillData(res);
      } catch {
        setDrillOpen(false);
      }
    },
    [chart, dateRangeOverride, drillMutation],
  );

  const title = widget.titleOverride || chart?.name || 'Custom Insight';
  const subtitle = chart
    ? `${DATA_SOURCE_REGISTRY[chart.source].label} · ${CHART_TYPE_REGISTRY[chart.chartType].label}${
        widget.rangeMode === 'fixed' ? ' · Fixed range' : ''
      }`
    : 'Custom chart widget';

  const menuItems: DropdownMenuItem[] = [
    ...(chart
      ? [
          {
            id: 'fullscreen',
            label: 'Full screen',
            icon: <Maximize2 className="h-3.5 w-3.5" />,
            onSelect: () => onOpenFullscreen(chart),
          },
          {
            id: 'edit',
            label: 'Edit chart in Studio',
            icon: <Edit3 className="h-3.5 w-3.5" />,
            onSelect: () => router.push(`${ROUTES.INSIGHTS}/${chart.id}/edit`),
          },
          {
            id: 'export-csv',
            label: 'Export CSV',
            icon: <Download className="h-3.5 w-3.5" />,
            onSelect: () => {
              const a = document.createElement('a');
              a.href = `${API_ROUTES.INSIGHTS_CHARTS}/${chart.id}/export?format=csv`;
              a.download = `${chart.name}.csv`;
              document.body.appendChild(a);
              a.click();
              a.remove();
            },
          },
        ]
      : []),
    {
      id: 'range-mode',
      label:
        widget.rangeMode === 'inherit'
          ? 'Use chart fixed date range'
          : 'Inherit dashboard date range',
      icon: <Calendar className="h-3.5 w-3.5" />,
      dividerBefore: true,
      onSelect: () =>
        onUpdateWidget(widget.id, {
          rangeMode: widget.rangeMode === 'inherit' ? 'fixed' : 'inherit',
        }),
    },
    {
      id: 'refresh',
      label: widget.refreshSeconds > 0 ? 'Disable auto-refresh' : 'Auto-refresh every 60s',
      icon: <RefreshCw className="h-3.5 w-3.5" />,
      onSelect: () =>
        onUpdateWidget(widget.id, {
          refreshSeconds: widget.refreshSeconds > 0 ? 0 : 60,
        }),
    },
    {
      id: 'unpin',
      label: 'Unpin from dashboard',
      icon: <PinOff className="h-3.5 w-3.5" />,
      danger: true,
      dividerBefore: true,
      onSelect: () => onRemove(widget.id),
    },
  ];

  const heightClass = widget.h <= 2 ? 'h-48' : widget.h >= 6 ? 'h-80' : 'h-64';

  return (
    <>
      <motion.section
        layout
        variants={staggerItem}
        aria-label={title}
        draggable={editMode}
        onDragStart={(event) => {
          if (editMode) {
            onDragStart(widget.id, event as unknown as DragEvent<HTMLDivElement>);
          }
        }}
        onDragOver={(event) => {
          event.preventDefault();
          if (editMode) onDragOver(widget.id);
        }}
        onDrop={(event) => {
          event.preventDefault();
          if (editMode) onDrop(widget.id);
        }}
        onDragEnd={onDragEnd}
        className={cn(
          colSpanClass,
          'min-w-0 transition-all duration-150',
          dragging && 'scale-[0.99] opacity-60',
          dragOver && 'rounded-2xl ring-2 ring-accent/70',
        )}
      >
        <ErrorBoundary>
          <div
            className={cn(
              'glass-panel flex h-full flex-col gap-3 rounded-2xl p-5',
              editMode && 'ring-1 ring-accent/35',
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-1.5">
                {editMode ? (
                  <span
                    aria-hidden="true"
                    title="Drag to reorder"
                    className="mt-0.5 -ml-1.5 shrink-0 cursor-grab rounded-md p-1 text-fg-muted hover:text-fg active:cursor-grabbing"
                  >
                    <GripVertical className="h-4 w-4" />
                  </span>
                ) : null}
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-fg">{title}</h2>
                  <p className="mt-0.5 truncate text-xs text-fg-muted">{subtitle}</p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {editMode ? (
                  <div
                    className="inline-flex items-center rounded-lg border border-line bg-surface-subtle/50 p-0.5 font-mono text-[11px]"
                    role="group"
                    aria-label="Resize widget width"
                  >
                    {([4, 6, 8, 12] as const).map((cols) => (
                      <button
                        key={cols}
                        type="button"
                        onClick={() => onResize(widget.id, cols)}
                        className={cn(
                          'cursor-pointer rounded-md px-1.5 py-0.5 transition-colors',
                          widget.w === cols
                            ? 'text-bg bg-accent font-semibold'
                            : 'text-fg-muted hover:text-fg',
                        )}
                      >
                        {cols === 12 ? 'Full' : `${cols}c`}
                      </button>
                    ))}
                  </div>
                ) : null}

                <DropdownMenu
                  label={`${title} options`}
                  items={menuItems}
                  trigger={
                    <button
                      type="button"
                      aria-label={`${title} menu`}
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-subtle hover:text-fg"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  }
                />
              </div>
            </div>

            <div className="min-w-0 flex-1">
              {chartQuery.isPending || (Boolean(chart) && dataQuery.isPending) ? (
                <ChartCardSkeleton className="h-60 border-0 bg-transparent p-0" />
              ) : chartQuery.isError ? (
                <ErrorState
                  title="Chart unavailable"
                  message="This saved chart may have been deleted or moved to Trash."
                  onRetry={() => void chartQuery.refetch()}
                />
              ) : dataQuery.isError ? (
                <ErrorState
                  title={`Could not load ${title}`}
                  message={
                    dataQuery.error instanceof Error ? dataQuery.error.message : 'Please try again.'
                  }
                  onRetry={() => void dataQuery.refetch()}
                />
              ) : chart && dataQuery.data ? (
                <Suspense
                  fallback={<ChartCardSkeleton className="h-60 border-0 bg-transparent p-0" />}
                >
                  <ChartRenderer
                    result={dataQuery.data}
                    options={chart.options}
                    heightClass={heightClass}
                    onPointClick={(dimKey, value) => void handlePointClick(dimKey, value)}
                  />
                </Suspense>
              ) : null}
            </div>
          </div>
        </ErrorBoundary>
      </motion.section>

      <DrillDownDrawer
        open={drillOpen}
        onClose={() => setDrillOpen(false)}
        loading={drillMutation.isPending}
        data={drillData}
      />
    </>
  );
}
