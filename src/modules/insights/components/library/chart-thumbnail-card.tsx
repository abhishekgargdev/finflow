'use client';

import { Copy, Edit3, Maximize2, MoreHorizontal, Pin, Star, Trash2 } from 'lucide-react';
import Link from 'next/link';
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
      <div className="flex h-44 items-center justify-center rounded-xl bg-surface-subtle/50 px-4 text-center text-xs text-fg-muted">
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
          'glass-panel flex rounded-2xl border border-line transition-colors hover:border-accent/40',
          isList
            ? 'flex-col items-stretch gap-4 p-4 sm:flex-row sm:items-center'
            : 'flex-col gap-3 p-4',
        )}
      >
        <div className={cn('flex items-start justify-between gap-2', isList && 'shrink-0 sm:w-64')}>
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => onOpenFullscreen(chart)}
              className="block max-w-full cursor-pointer truncate text-left text-sm font-semibold text-fg transition-colors hover:text-accent"
            >
              {chart.name}
            </button>
            <p className="mt-0.5 truncate text-xs text-fg-muted">
              {sourceMeta.label} · {typeMeta.label}
              {chart.pinnedDashboardIds.length > 0
                ? ` · Pinned (${chart.pinnedDashboardIds.length})`
                : ''}
            </p>
            {chart.description ? (
              <p className="mt-1 line-clamp-1 text-xs text-fg-secondary">{chart.description}</p>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() =>
              toggleFavMutation.mutate({ id: chart.id, isFavorite: !chart.isFavorite })
            }
            aria-label={chart.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            className={cn(
              'inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors',
              chart.isFavorite
                ? 'bg-warning-soft/50 text-warning'
                : 'text-fg-muted hover:bg-surface-subtle hover:text-fg',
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
            'cursor-pointer overflow-hidden rounded-xl border border-line/60 bg-surface-subtle/35 p-2.5',
            isList ? 'min-w-0 flex-1' : 'w-full',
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
            isList ? 'shrink-0 sm:flex-col sm:items-end sm:pt-0' : 'border-t border-line/70 pt-2.5',
          )}
        >
          <div className="flex min-w-0 items-center gap-1.5">
            {chart.tags.slice(0, 2).map((tag) => (
              <span key={tag} className="max-w-[90px] truncate font-mono text-[11px] text-fg-muted">
                #{tag}
              </span>
            ))}
          </div>

          <div className="flex shrink-0 items-center gap-1">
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
