'use client';

import Link from 'next/link';
import { BarChart3, Check, LayoutGrid, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { ListItemSkeleton } from '@/components/skeletons';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Tabs, type TabItem } from '@/components/ui/tabs';
import {
  DASHBOARD_WIDGET_REGISTRY,
  DEFAULT_DASHBOARD_WIDGET_ORDER,
  type DashboardWidgetId,
} from '@/constants/dashboard';
import { CHART_TYPE_REGISTRY, DATA_SOURCE_REGISTRY } from '@/constants/insights';
import { ROUTES } from '@/constants/routes';
import { useChartsListQuery } from '@/modules/insights/hooks';
import type { AddDashboardWidgetInput, DashboardLayoutDTO } from '@/modules/insights/schema';

interface AddWidgetDrawerProps {
  open: boolean;
  onClose: () => void;
  dashboard: DashboardLayoutDTO | null;
  adding: boolean;
  onAddWidget: (widget: AddDashboardWidgetInput) => void;
}

/**
 * Unified Add Widget panel combining FinFlow built-in widgets and user-created
 * Insights Studio charts, plus a direct CTA to build a new custom chart.
 */
export function AddWidgetDrawer({
  open,
  onClose,
  dashboard,
  adding,
  onAddWidget,
}: AddWidgetDrawerProps) {
  const [activeTab, setActiveTab] = useState<'custom' | 'builtin'>('custom');
  const [search, setSearch] = useState('');

  const chartsQuery = useChartsListQuery();
  const charts = useMemo(() => chartsQuery.data ?? [], [chartsQuery.data]);

  const pinnedSet = useMemo(() => {
    const set = new Set<string>();
    for (const w of dashboard?.widgets ?? []) {
      if (!w.hidden) set.add(`${w.kind}:${w.refId}`);
    }
    return set;
  }, [dashboard?.widgets]);

  const filteredBuiltin = useMemo(() => {
    const q = search.trim().toLowerCase();
    return DEFAULT_DASHBOARD_WIDGET_ORDER.filter((id) => {
      if (!q) return true;
      const meta = DASHBOARD_WIDGET_REGISTRY[id];
      return (
        meta.title.toLowerCase().includes(q) || meta.description.toLowerCase().includes(q)
      );
    });
  }, [search]);

  const filteredCharts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return charts.filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.source.toLowerCase().includes(q) ||
        c.chartType.toLowerCase().includes(q)
      );
    });
  }, [charts, search]);

  const tabs: TabItem[] = [
    { id: 'custom', label: `Custom Charts (${charts.length})` },
    { id: 'builtin', label: `Built-in (${DEFAULT_DASHBOARD_WIDGET_ORDER.length})` },
  ];

  const handlePinBuiltin = (widgetId: DashboardWidgetId) => {
    const meta = DASHBOARD_WIDGET_REGISTRY[widgetId];
    onAddWidget({
      kind: 'builtin',
      refId: widgetId,
      w: meta.desktopSpan,
      h: widgetId === 'kpi_summary' ? 2 : 4,
      rangeMode: 'inherit',
      refreshSeconds: 0,
    });
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Add Dashboard Widget"
      description={
        dashboard
          ? `Pin built-in widgets or saved Insights Studio charts to "${dashboard.name}".`
          : 'Pin widgets to your active dashboard.'
      }
      side="right"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent-soft/15 p-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-fg">Need a bespoke metric?</p>
            <p className="text-[11px] text-fg-muted">
              Build any chart, KPI, or pivot table in Insights Studio.
            </p>
          </div>
          <Link href={ROUTES.INSIGHTS_NEW} onClick={onClose}>
            <Button variant="primary" size="sm">
              <Plus className="h-3.5 w-3.5 mr-1" />
              New Chart
            </Button>
          </Link>
        </div>

        <Tabs
          tabs={tabs}
          activeTab={activeTab}
          onChange={(id) => setActiveTab(id as 'custom' | 'builtin')}
        />

        <div className="relative">
          <Search className="h-4 w-4 text-fg-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            aria-label="Filter widgets"
            placeholder={
              activeTab === 'custom' ? 'Search your saved charts...' : 'Search built-in widgets...'
            }
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        {activeTab === 'custom' ? (
          chartsQuery.isPending ? (
            <div className="space-y-2.5">
              <ListItemSkeleton />
              <ListItemSkeleton />
              <ListItemSkeleton />
            </div>
          ) : filteredCharts.length === 0 ? (
            <EmptyState
              illustration={charts.length === 0 ? 'insightsChart' : 'searchNotFound'}
              illustrationTone="accent"
              title={charts.length === 0 ? 'No saved charts yet' : 'No matching charts'}
              description={
                charts.length === 0
                  ? 'Create a custom chart in Insights Studio and pin it here to track live updates.'
                  : 'Try another search query.'
              }
            />
          ) : (
            <div className="space-y-2">
              {filteredCharts.map((chart) => {
                const isPinned = pinnedSet.has(`custom:${chart.id}`);
                return (
                  <div
                    key={chart.id}
                    className="rounded-xl border border-line bg-surface-subtle/35 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-fg truncate">{chart.name}</p>
                      <p className="text-xs text-fg-muted truncate">
                        {DATA_SOURCE_REGISTRY[chart.source].label} ·{' '}
                        {CHART_TYPE_REGISTRY[chart.chartType].label}
                      </p>
                    </div>
                    <Button
                      variant={isPinned ? 'ghost' : 'secondary'}
                      size="sm"
                      disabled={isPinned || adding}
                      onClick={() =>
                        onAddWidget({
                          kind: 'custom',
                          refId: chart.id,
                          w: chart.chartType === 'kpi_card' ? 4 : 6,
                          h: chart.chartType === 'kpi_card' ? 2 : 4,
                          rangeMode: 'inherit',
                          refreshSeconds: 0,
                        })
                      }
                    >
                      {isPinned ? (
                        <>
                          <Check className="h-3.5 w-3.5 mr-1 text-gain" />
                          Pinned
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5 mr-1" />
                          Pin
                        </>
                      )}
                    </Button>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <div className="space-y-2">
            {filteredBuiltin.map((widgetId) => {
              const meta = DASHBOARD_WIDGET_REGISTRY[widgetId];
              const isPinned = pinnedSet.has(`builtin:${widgetId}`);
              return (
                <div
                  key={widgetId}
                  className="rounded-xl border border-line bg-surface-subtle/35 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex items-start gap-2.5">
                    <LayoutGrid className="h-4 w-4 text-accent mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-fg truncate">{meta.title}</p>
                      <p className="text-xs text-fg-muted line-clamp-1">{meta.description}</p>
                    </div>
                  </div>
                  <Button
                    variant={isPinned ? 'ghost' : 'secondary'}
                    size="sm"
                    disabled={isPinned || adding}
                    onClick={() => handlePinBuiltin(widgetId)}
                  >
                    {isPinned ? (
                      <>
                        <Check className="h-3.5 w-3.5 mr-1 text-gain" />
                        Added
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5 mr-1" />
                        Add
                      </>
                    )}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Drawer>
  );
}
