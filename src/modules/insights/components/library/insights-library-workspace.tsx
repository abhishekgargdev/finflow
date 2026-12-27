'use client';

import { LayoutGrid, List, Pin, Plus, Search, Sparkles, Star } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { ChartCardSkeleton } from '@/components/skeletons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Tabs, type TabItem } from '@/components/ui/tabs';
import {
  CHART_TYPES,
  CHART_TYPE_REGISTRY,
  DATA_SOURCE_REGISTRY,
  INSIGHTS_DATA_SOURCES,
  INSIGHTS_TEMPLATES,
} from '@/constants/insights';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';
import { useChartsListQuery, useDashboardsQuery } from '@/modules/insights/hooks';
import type { ChartDefinitionDTO } from '@/modules/insights/schema';
import { ChartFullscreenModal } from './chart-fullscreen-modal';
import { ChartThumbnailCard } from './chart-thumbnail-card';
import { MultiChartReportsPanel } from './multi-chart-reports-panel';

const SOURCE_FILTER_OPTIONS = [
  { value: '', label: 'All data sources' },
  ...INSIGHTS_DATA_SOURCES.map((s) => ({ value: s, label: DATA_SOURCE_REGISTRY[s].label })),
];

const TYPE_FILTER_OPTIONS = [
  { value: '', label: 'All chart types' },
  ...CHART_TYPES.map((t) => ({ value: t, label: CHART_TYPE_REGISTRY[t].label })),
];

const SORT_OPTIONS = [
  { value: 'updatedAt:desc', label: 'Recently updated' },
  { value: 'createdAt:desc', label: 'Newest created' },
  { value: 'name:asc', label: 'Name (A–Z)' },
];

/**
 * Main Insights Studio workspace (/insights): searchable library of saved charts,
 * 12 ready-made templates, and multi-chart composed reports.
 */
export function InsightsLibraryWorkspace() {
  const [activeTab, setActiveTab] = useState<'library' | 'templates' | 'reports'>('library');
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [sortValue, setSortValue] = useState('updatedAt:desc');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [fullscreenChart, setFullscreenChart] = useState<ChartDefinitionDTO | null>(null);

  const [sortBy, sortOrder] = sortValue.split(':') as [
    'updatedAt' | 'createdAt' | 'name',
    'asc' | 'desc',
  ];

  const chartsQuery = useChartsListQuery({
    search: search.trim() || undefined,
    source: sourceFilter || undefined,
    chartType: typeFilter || undefined,
    favoritesOnly: favoritesOnly || undefined,
    pinnedOnly: pinnedOnly || undefined,
    sortBy,
    sortOrder,
  });

  const allChartsQuery = useChartsListQuery();
  const dashboardsQuery = useDashboardsQuery();

  const charts = chartsQuery.data ?? [];
  const allCharts = allChartsQuery.data ?? charts;
  const dashboards = dashboardsQuery.data ?? [];

  const tabs = useMemo<TabItem[]>(
    () => [
      { id: 'library', label: `Saved Charts (${allCharts.length})` },
      { id: 'templates', label: `Templates (${INSIGHTS_TEMPLATES.length})` },
      { id: 'reports', label: 'Multi-Chart Reports' },
    ],
    [allCharts.length],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Insights Studio"
        description="Build custom charts, KPIs, and pivot tables from any FinFlow module and pin them live to your dashboards."
        actions={
          <Link href={ROUTES.INSIGHTS_NEW}>
            <Button variant="primary">
              <Plus className="mr-1.5 h-4 w-4" />
              New Chart
            </Button>
          </Link>
        }
      />

      <Tabs
        items={tabs}
        activeId={activeTab}
        onChange={(id) => setActiveTab(id as 'library' | 'templates' | 'reports')}
      />

      {activeTab === 'library' ? (
        <div className="space-y-4">
          {/* Filter & View Bar */}
          <div className="glass-panel flex flex-col gap-3 rounded-2xl border border-line p-3.5 lg:flex-row lg:items-center">
            <div className="relative w-full flex-1 sm:min-w-[200px]">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-muted" />
              <Input
                aria-label="Search saved charts"
                placeholder="Search charts by title, description, or tag..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>

            <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
              <div className="sm:w-40">
                <Select
                  aria-label="Filter by data source"
                  value={sourceFilter}
                  onChange={(e) => setSourceFilter(e.target.value)}
                  options={SOURCE_FILTER_OPTIONS}
                />
              </div>
              <div className="sm:w-40">
                <Select
                  aria-label="Filter by chart type"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  options={TYPE_FILTER_OPTIONS}
                />
              </div>
              <div className="sm:w-40">
                <Select
                  aria-label="Sort charts"
                  value={sortValue}
                  onChange={(e) => setSortValue(e.target.value)}
                  options={SORT_OPTIONS}
                />
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  variant={favoritesOnly ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setFavoritesOnly((prev) => !prev)}
                  aria-pressed={favoritesOnly}
                >
                  <Star className="mr-1 h-3.5 w-3.5" />
                  Favorites
                </Button>
                <Button
                  variant={pinnedOnly ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setPinnedOnly((prev) => !prev)}
                  aria-pressed={pinnedOnly}
                >
                  <Pin className="mr-1 h-3.5 w-3.5" />
                  Pinned
                </Button>
                <div className="inline-flex rounded-lg border border-line bg-surface-subtle/40 p-0.5">
                  <button
                    type="button"
                    aria-label="Grid view"
                    aria-pressed={viewMode === 'grid'}
                    onClick={() => setViewMode('grid')}
                    className={cn(
                      'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md transition-colors',
                      viewMode === 'grid'
                        ? 'bg-surface text-fg shadow-xs'
                        : 'text-fg-muted hover:text-fg',
                    )}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="List view"
                    aria-pressed={viewMode === 'list'}
                    onClick={() => setViewMode('list')}
                    className={cn(
                      'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md transition-colors',
                      viewMode === 'list'
                        ? 'bg-surface text-fg shadow-xs'
                        : 'text-fg-muted hover:text-fg',
                    )}
                  >
                    <List className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Charts Grid / List */}
          {chartsQuery.isPending ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              <ChartCardSkeleton />
              <ChartCardSkeleton />
              <ChartCardSkeleton />
            </div>
          ) : chartsQuery.isError ? (
            <ErrorState
              title="Could not load saved charts"
              message={
                chartsQuery.error instanceof Error ? chartsQuery.error.message : 'Try again.'
              }
              onRetry={() => void chartsQuery.refetch()}
            />
          ) : charts.length === 0 ? (
            <EmptyState
              illustration={
                search || sourceFilter || typeFilter || favoritesOnly || pinnedOnly
                  ? 'searchNotFound'
                  : 'insightsChart'
              }
              illustrationTone="accent"
              title={
                search || sourceFilter || typeFilter || favoritesOnly || pinnedOnly
                  ? 'No charts match these filters'
                  : 'Create your first custom insight'
              }
              description={
                search || sourceFilter || typeFilter || favoritesOnly || pinnedOnly
                  ? 'Clear one or more filters to view all saved charts.'
                  : 'Start from scratch, ask AI to draft a chart, or pick one of the 12 curated templates.'
              }
              actionLabel={
                search || sourceFilter || typeFilter || favoritesOnly || pinnedOnly
                  ? 'Reset Filters'
                  : 'Explore 12 Templates'
              }
              onAction={() => {
                if (search || sourceFilter || typeFilter || favoritesOnly || pinnedOnly) {
                  setSearch('');
                  setSourceFilter('');
                  setTypeFilter('');
                  setFavoritesOnly(false);
                  setPinnedOnly(false);
                } else {
                  setActiveTab('templates');
                }
              }}
            />
          ) : (
            <div
              className={cn(
                viewMode === 'grid'
                  ? 'grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3'
                  : 'flex flex-col gap-3',
              )}
            >
              {charts.map((chart) => (
                <ChartThumbnailCard
                  key={chart.id}
                  chart={chart}
                  dashboards={dashboards}
                  viewMode={viewMode}
                  onOpenFullscreen={setFullscreenChart}
                />
              ))}
            </div>
          )}
        </div>
      ) : activeTab === 'templates' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {INSIGHTS_TEMPLATES.map((tpl) => {
            const sourceMeta = DATA_SOURCE_REGISTRY[tpl.definition.source];
            const typeMeta = CHART_TYPE_REGISTRY[tpl.definition.chartType];
            return (
              <article
                key={tpl.id}
                className="glass-panel flex flex-col justify-between gap-4 rounded-2xl border border-line p-5 transition-colors hover:border-accent/40"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-fg-muted">
                    <span>{tpl.category}</span>
                    <span className="font-mono text-[11px]">{typeMeta.label}</span>
                  </div>
                  <h3 className="text-base font-semibold text-fg">{tpl.name}</h3>
                  <p className="text-xs leading-relaxed text-fg-secondary">{tpl.description}</p>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-line/70 pt-3">
                  <span className="text-xs text-fg-muted">{sourceMeta.label}</span>
                  <Link href={`${ROUTES.INSIGHTS_NEW}?template=${tpl.id}`}>
                    <Button variant="secondary" size="sm">
                      <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                      Use Template
                    </Button>
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <MultiChartReportsPanel charts={allCharts} />
      )}

      <ChartFullscreenModal
        chart={fullscreenChart}
        dashboards={dashboards}
        onClose={() => setFullscreenChart(null)}
      />
    </div>
  );
}
