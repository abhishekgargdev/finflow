'use client';

import Link from 'next/link';
import {
  Copy,
  Edit3,
  Maximize2,
  MoreHorizontal,
  Pin,
  Star,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { LazyRender } from '@/components/common/lazy-render';
import { ChartCardSkeleton } from '@/components/skeletons';
import { Button } from '@/components/ui/button';
import { DropdownMenu, type DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { CHART_TYPE_REGISTRY, DATA_SOURCE_REGISTRY } from '@/constants/insights';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';
import { ChartRenderer } from '@/modules/insights/components/charts';
import {
  useAddDashboardWidgetMutation,
  useDeleteChartMutation,
  useDuplicateChartMutation,
  useExecuteChartQuery,
  useToggleFavoriteChartMutation,
} from '@/modules/insights/hooks';
import type { ChartDefinitionDTO, DashboardLayoutDTO } from '@/modules/insights/schema';

interface ChartThumbnailCardProps {
  chart: ChartDefinitionDTO;
  dashboards: DashboardLayoutDTO[];
  viewMode: 'grid' | 'list';
  onOpenFullscreen: (chart: ChartDefinitionDTO) => void;
}

function ThumbnailChartPreview({ chart }: { chart: ChartDefinitionDTO }) {
  const query = useExecuteChartQuery({ chartId: chart.id }, { enabled: true });

  if (query.isPending) {
    return <ChartCardSkeleton className="h-44 border-0 bg-transparent p-0" />;
  }
  if (query.isError || !query.data) {
    return (
      <div className="h-44 rounded-xl bg-surface-subtle/50 flex items-center justify-center text-xs text-fg-muted px-4 text-center">
        Preview unavailable right now
      </div>
    );
  }
  return (
    <ChartRenderer
      result={query.data}
      options={chart.options}
      compact
      heightClass="h-44"
      showTableToggle={false}
    />
  );
}

/**
 * Saved chart card for the Insights Library supporting grid & list views, lazy-loaded live
 * thumbnails, favorite toggle, dashboard pinning, duplication, and confirmed deletion.
 */
export function ChartThumbnailCard({
  chart,
  dashboards,
  viewMode,
  onOpenFullscreen,
}: ChartThumbnailCardProps) {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const toggleFavMutation = useToggleFavoriteChartMutation();
  const duplicateMutation = useDuplicateChartMutation();
  const deleteMutation = useDeleteChartMutation();
  const pinMutation = useAddDashboardWidgetMutation();

  const sourceMeta = DATA_SOURCE_REGISTRY[chart.source];
  const typeMeta = CHART_TYPE_REGISTRY[chart.chartType];

  const pinMenuItems: DropdownMenuItem[] = dashboards.map((dash) => {
    const alreadyPinned = dash.widgets.some(
      (w) => w.kind === 'custom' && w.refId === chart.id && !w.hidden,
    );
    return {
      id: dash.id,
      label: alreadyPinned ? `${dash.name} (Pinned)` : `Pin to ${dash.name}`,
      icon: <Pin className="h-3.5 w-3.5" />,
      disabled: alreadyPinned || pinMutation.isPending,
      onSelect: () => {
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
        });
      },
    };
  });

  const actionItems: DropdownMenuItem[] = [
    {
      id: 'fullscreen',
      label: 'Open full screen',
      icon: <Maximize2 className="h-3.5 w-3.5" />,
      onSelect: () => onOpenFullscreen(chart),
    },
    {
      id: 'duplicate',
      label: 'Duplicate chart',
      icon: <Copy className="h-3.5 w-3.5" />,
      disabled: duplicateMutation.isPending,
      onSelect: () => duplicateMutation.mutate(chart.id),
    },
    {
      id: 'delete',
      label: 'Move to Trash',
      icon: <Trash2 className="h-3.5 w-3.5" />,
      danger: true,
      dividerBefore: true,
      onSelect: () => setConfirmDeleteOpen(true),
    },
  ];

  const isList = viewMode === 'list';

  return (
    <>
      <article
        className={cn(
          'glass-panel rounded-2xl border border-line transition-colors hover:border-accent/40 flex',
          isList ? 'flex-col sm:flex-row items-stretch sm:items-center gap-4 p-4' : 'flex-col p-4 gap-3',
        )}
      >
        <div className={cn('flex items-start justify-between gap-2', isList && 'sm:w-64 shrink-0')}>
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => onOpenFullscreen(chart)}
              className="text-left text-sm font-semibold text-fg hover:text-accent transition-colors truncate block max-w-full cursor-pointer"
            >
              {chart.name}
            </button>
            <p className="text-xs text-fg-muted mt-0.5 truncate">
              {sourceMeta.label} · {typeMeta.label}
              {chart.pinnedDashboardsCount > 0
                ? ` · Pinned (${chart.pinnedDashboardsCount})`
                : ''}
            </p>
            {chart.description ? (
              <p className="text-xs text-fg-secondary mt-1 line-clamp-1">{chart.description}</p>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() =>
              toggleFavMutation.mutate({ id: chart.id, isFavorite: !chart.isFavorite })
            }
            aria-label={chart.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            className={cn(
              'h-8 w-8 rounded-lg inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer',
              chart.isFavorite
                ? 'text-warning bg-warning-soft/50'
                : 'text-fg-muted hover:text-fg hover:bg-surface-subtle',
            )}
          >
            <Star className={cn('h-4 w-4', chart.isFavorite && 'fill-current')} />
          </button>
        </div>

        <div
          onClick={() => onOpenFullscreen(chart)}
          role="button"
          tabIndex={0}
          aria-label={`Inspect ${chart.name}`}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenFullscreen(chart);
            }
          }}
          className={cn(
            'rounded-xl bg-surface-subtle/35 border border-line/60 p-2.5 cursor-pointer overflow-hidden',
            isList ? 'flex-1 min-w-0' : 'w-full',
          )}
        >
          <LazyRender
            minHeight={176}
            skeleton={<ChartCardSkeleton className="h-44 border-0 bg-transparent p-0" />}
          >
            <ThumbnailChartPreview chart={chart} />
          </LazyRender>
        </div>

        <div
          className={cn(
            'flex items-center justify-between gap-2 pt-1',
            isList ? 'sm:flex-col sm:items-end sm:pt-0 shrink-0' : 'border-t border-line/70 pt-2.5',
          )}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {chart.tags.slice(0, 2).map((tag) => (
              <span
                key={tag}
                className="text-[11px] text-fg-muted font-mono truncate max-w-[90px]"
              >
                #{tag}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <Link href={`${ROUTES.INSIGHTS}/${chart.id}/edit`}>
              <Button variant="ghost" size="sm" aria-label={`Edit ${chart.name}`}>
                <Edit3 className="h-3.5 w-3.5" />
                <span className="sr-only sm:not-sr-only sm:ml-1">Edit</span>
              </Button>
            </Link>

            {pinMenuItems.length > 0 ? (
              <DropdownMenu
                label="Pin to dashboard"
                items={pinMenuItems}
                trigger={
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={pinMutation.isPending}
                    aria-label="Pin chart to dashboard"
                  >
                    <Pin className="h-3.5 w-3.5" />
                  </Button>
                }
              />
            ) : null}

            <DropdownMenu
              label="More chart actions"
              items={actionItems}
              trigger={
                <Button variant="ghost" size="sm" aria-label="More actions">
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              }
            />
          </div>
        </div>
      </article>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={async () => {
          await deleteMutation.mutateAsync(chart.id);
          setConfirmDeleteOpen(false);
        }}
        title={`Delete "${chart.name}"?`}
        description="This chart will be moved to Trash and unpinned from all dashboards. You can restore it within 30 days."
        confirmLabel="Move to Trash"
        variant="danger"
        loading={deleteMutation.isPending}
      />
    </>
  );
}
