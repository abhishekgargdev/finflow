'use client';

import { ChevronDown, Plus, RefreshCw } from 'lucide-react';
import { motion } from 'motion/react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useState, type DragEvent, type ReactNode } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { DEFAULT_CURRENCY } from '@/constants/currencies';
import {
  DASHBOARD_WIDGET_REGISTRY,
  DEFAULT_DASHBOARD_WIDGET_ORDER,
  type DashboardRange,
  type DashboardWidgetId,
} from '@/constants/dashboard';
import { getDateRangePreset, toInputDateString, type DateRangeValue } from '@/lib/date';
import { stagger } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { AiAdvisorDrawer } from '@/modules/dashboard/components/ai-advisor-drawer';
import { CustomizeLayoutDrawer } from '@/modules/dashboard/components/customize-layout-drawer';
import { DashboardRemindersBanner } from '@/modules/dashboard/components/dashboard-reminders-banner';
import {
  DashboardCommandCenterSkeleton,
  KpiStripSkeleton,
  WidgetPanelSkeleton,
} from '@/modules/dashboard/components/dashboard-skeleton';
import { WidgetFrame } from '@/modules/dashboard/components/widget-frame';
import { AiInsightWidget } from '@/modules/dashboard/components/widgets/ai-insight-widget';
import { BudgetProgressWidget } from '@/modules/dashboard/components/widgets/budget-progress-widget';
import { GreetingHeader } from '@/modules/dashboard/components/widgets/greeting-header';
import { HealthScoreWidget } from '@/modules/dashboard/components/widgets/health-score-widget';
import { KpiStripWidget } from '@/modules/dashboard/components/widgets/kpi-strip-widget';
import {
  GroupExpensesWidget,
  LendingSnapshotWidget,
} from '@/modules/dashboard/components/widgets/lending-group-widgets';
import {
  RecentTransactionsWidget,
  UpcomingBillsWidget,
} from '@/modules/dashboard/components/widgets/upcoming-recent-widgets';
import {
  useDashboardOverviewQuery,
  usePullToRefresh,
  useUpdateDashboardPreferencesMutation,
  type DashboardFilterParams,
} from '@/modules/dashboard/hooks';
import type { DashboardOverviewResponse } from '@/modules/dashboard/schema';
import {
  AddWidgetDrawer,
  CustomChartWidget,
  DashboardTabsBar,
} from '@/modules/insights/components/dashboard';
import { ChartFullscreenModal } from '@/modules/insights/components/library';
import {
  useAddDashboardWidgetMutation,
  useDashboardsQuery,
  useRemoveDashboardWidgetMutation,
  useSaveDashboardLayoutMutation,
} from '@/modules/insights/hooks';
import {
  buildDefaultOverviewWidgets,
  reorderDashboardWidgets,
  resizeDashboardWidget,
  selectVisibleWidgetsForViewport,
  updateWidgetInLayout,
} from '@/modules/insights/layout-reducer';
import type { ChartDefinitionDTO, DashboardWidgetConfig } from '@/modules/insights/schema';
import { GettingStartedChecklist } from '@/modules/onboarding/components';

const AccountsOverviewWidget = dynamic(
  () =>
    import('@/modules/dashboard/components/widgets/accounts-overview-widget').then(
      (mod) => mod.AccountsOverviewWidget,
    ),
  { ssr: false, loading: () => <WidgetPanelSkeleton heightClass="h-60" /> },
);

const CashFlowWidget = dynamic(
  () =>
    import('@/modules/dashboard/components/widgets/cash-flow-widget').then(
      (mod) => mod.CashFlowWidget,
    ),
  { ssr: false, loading: () => <WidgetPanelSkeleton heightClass="h-60" /> },
);

const ExpenseCategoryDonutWidget = dynamic(
  () =>
    import('@/modules/dashboard/components/widgets/expense-category-donut-widget').then(
      (mod) => mod.ExpenseCategoryDonutWidget,
    ),
  { ssr: false, loading: () => <WidgetPanelSkeleton heightClass="h-60" /> },
);

const IncomeVsExpenseWidget = dynamic(
  () =>
    import('@/modules/dashboard/components/widgets/income-vs-expense-widget').then(
      (mod) => mod.IncomeVsExpenseWidget,
    ),
  { ssr: false, loading: () => <WidgetPanelSkeleton heightClass="h-60" /> },
);

const InvestmentsSnapshotWidget = dynamic(
  () =>
    import('@/modules/dashboard/components/widgets/investments-snapshot-widget').then(
      (mod) => mod.InvestmentsSnapshotWidget,
    ),
  { ssr: false, loading: () => <WidgetPanelSkeleton heightClass="h-60" /> },
);

const SpendingHeatmapWidget = dynamic(
  () =>
    import('@/modules/dashboard/components/widgets/spending-heatmap-widget').then(
      (mod) => mod.SpendingHeatmapWidget,
    ),
  { ssr: false, loading: () => <WidgetPanelSkeleton heightClass="h-60" /> },
);

const DESKTOP_SPAN_CLASS: Record<number, string> = {
  3: 'xl:col-span-3',
  4: 'xl:col-span-4',
  5: 'xl:col-span-5',
  6: 'xl:col-span-6',
  7: 'xl:col-span-7',
  8: 'xl:col-span-8',
  9: 'xl:col-span-9',
  10: 'xl:col-span-10',
  11: 'xl:col-span-11',
  12: 'xl:col-span-12',
};

function getGridSpanClass(w: number): string {
  const clamped = Math.min(12, Math.max(3, Math.round(w)));
  const tabletClass = clamped >= 7 ? 'md:col-span-2' : 'md:col-span-1';
  return cn('col-span-1', tabletClass, DESKTOP_SPAN_CLASS[clamped] ?? 'xl:col-span-6');
}

function getWidgetSkeleton(widgetId: DashboardWidgetId): ReactNode {
  if (widgetId === 'kpi_summary') return <KpiStripSkeleton />;
  if (widgetId === 'recent_transactions') return <WidgetPanelSkeleton heightClass="h-72" />;
  return <WidgetPanelSkeleton heightClass="h-60" />;
}

export function DashboardWorkspace() {
  const { toast } = useToast();
  const [range, setRange] = useState<DashboardRange>('this_month');
  const [customRange, setCustomRange] = useState<DateRangeValue>(() => getDateRangePreset('mtd'));
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [addWidgetOpen, setAddWidgetOpen] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [selectedDashboardId, setSelectedDashboardId] = useState<string | null>(null);
  const [fullscreenChart, setFullscreenChart] = useState<ChartDefinitionDTO | null>(null);
  const [advisorOpen, setAdvisorOpen] = useState(false);
  const [advisorSeedPrompt, setAdvisorSeedPrompt] = useState('');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [showAllOnMobile, setShowAllOnMobile] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const filterParams = useMemo<DashboardFilterParams>(
    () => ({
      range,
      from: range === 'custom' ? toInputDateString(customRange.from) : undefined,
      to: range === 'custom' ? toInputDateString(customRange.to) : undefined,
    }),
    [range, customRange.from, customRange.to],
  );

  const dashboardQuery = useDashboardOverviewQuery(filterParams);
  const dashboardsQuery = useDashboardsQuery();
  const prefsMutation = useUpdateDashboardPreferencesMutation(filterParams);
  const saveLayoutMutation = useSaveDashboardLayoutMutation();
  const addWidgetMutation = useAddDashboardWidgetMutation();
  const removeWidgetMutation = useRemoveDashboardWidgetMutation();

  const handleRefresh = useCallback(async () => {
    await Promise.all([dashboardQuery.refetch(), dashboardsQuery.refetch()]);
  }, [dashboardQuery, dashboardsQuery]);

  const { pullDistance, refreshing, readyToRelease } = usePullToRefresh(handleRefresh);

  const data = dashboardQuery.data;
  const dashboards = useMemo(() => dashboardsQuery.data ?? [], [dashboardsQuery.data]);

  const activeDashboard = useMemo(() => {
    if (dashboards.length === 0) return null;
    if (selectedDashboardId) {
      const found = dashboards.find((d) => d.id === selectedDashboardId);
      if (found) return found;
    }
    return dashboards.find((d) => d.isDefault) ?? dashboards[0] ?? null;
  }, [dashboards, selectedDashboardId]);

  const order = useMemo<DashboardWidgetId[]>(
    () => data?.preferences.order ?? [...DEFAULT_DASHBOARD_WIDGET_ORDER],
    [data?.preferences.order],
  );
  const hidden = useMemo<DashboardWidgetId[]>(
    () => data?.preferences.hidden ?? [],
    [data?.preferences.hidden],
  );

  const layoutWidgets = useMemo<DashboardWidgetConfig[]>(() => {
    if (activeDashboard) return activeDashboard.widgets;
    return buildDefaultOverviewWidgets(order, hidden);
  }, [activeDashboard, order, hidden]);

  const { visible: visibleWidgets, cappedCount } = useMemo(
    () => selectVisibleWidgetsForViewport(layoutWidgets, isMobileViewport, showAllOnMobile),
    [layoutWidgets, isMobileViewport, showAllOnMobile],
  );

  const hiddenCount = useMemo(() => layoutWidgets.filter((w) => w.hidden).length, [layoutWidgets]);

  const persistLegacyLayout = useCallback(
    (nextOrder: DashboardWidgetId[], nextHidden: DashboardWidgetId[]) => {
      prefsMutation.mutate({ order: nextOrder, hidden: nextHidden });
      if (activeDashboard?.isDefault) {
        const customWidgets = activeDashboard.widgets.filter((w) => w.kind === 'custom');
        const nextBuiltins = buildDefaultOverviewWidgets(nextOrder, nextHidden);
        const merged = [
          ...nextBuiltins,
          ...customWidgets.map((w, idx) => ({ ...w, order: nextBuiltins.length + idx })),
        ];
        saveLayoutMutation.mutate({
          dashboardId: activeDashboard.id,
          payload: { widgets: merged },
        });
      }
    },
    [prefsMutation, activeDashboard, saveLayoutMutation],
  );

  const persistDashboardWidgets = useCallback(
    (nextWidgets: DashboardWidgetConfig[]) => {
      if (!activeDashboard) return;
      saveLayoutMutation.mutate({
        dashboardId: activeDashboard.id,
        payload: { widgets: nextWidgets },
      });
    },
    [activeDashboard, saveLayoutMutation],
  );

  const handleHideBuiltinWidget = useCallback(
    (widgetId: DashboardWidgetId) => {
      if (activeDashboard) {
        const target = activeDashboard.widgets.find(
          (w) => w.kind === 'builtin' && w.refId === widgetId,
        );
        if (target) {
          persistDashboardWidgets(
            updateWidgetInLayout(activeDashboard.widgets, target.id, { hidden: true }),
          );
        }
      } else {
        const nextHidden = hidden.includes(widgetId) ? hidden : [...hidden, widgetId];
        prefsMutation.mutate({ order: [...order], hidden: nextHidden });
      }
      toast({
        variant: 'info',
        title: `${DASHBOARD_WIDGET_REGISTRY[widgetId].title} hidden`,
        description: 'Re-add any widget anytime from Add Widget or Customize.',
      });
    },
    [activeDashboard, hidden, order, persistDashboardWidgets, prefsMutation, toast],
  );

  const handleRemoveCustomWidget = useCallback(
    (widgetConfigId: string) => {
      if (!activeDashboard) return;
      removeWidgetMutation.mutate({
        dashboardId: activeDashboard.id,
        widgetId: widgetConfigId,
      });
    },
    [activeDashboard, removeWidgetMutation],
  );

  const handleResizeWidget = useCallback(
    (widgetConfigId: string, nextW: number) => {
      if (!activeDashboard) return;
      persistDashboardWidgets(
        resizeDashboardWidget(activeDashboard.widgets, widgetConfigId, nextW),
      );
    },
    [activeDashboard, persistDashboardWidgets],
  );

  const handleUpdateCustomWidget = useCallback(
    (
      widgetConfigId: string,
      patch: Partial<Pick<DashboardWidgetConfig, 'rangeMode' | 'refreshSeconds' | 'titleOverride'>>,
    ) => {
      if (!activeDashboard) return;
      persistDashboardWidgets(updateWidgetInLayout(activeDashboard.widgets, widgetConfigId, patch));
    },
    [activeDashboard, persistDashboardWidgets],
  );

  const handleDragStart = useCallback((widgetKey: string, event: DragEvent<HTMLDivElement>) => {
    setDraggingId(widgetKey);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', widgetKey);
  }, []);

  const handleDragOver = useCallback(
    (widgetKey: string) => {
      if (draggingId && draggingId !== widgetKey) {
        setDragOverId(widgetKey);
      }
    },
    [draggingId],
  );

  const handleDrop = useCallback(
    (targetKey: string) => {
      if (!draggingId || draggingId === targetKey) {
        setDraggingId(null);
        setDragOverId(null);
        return;
      }

      if (activeDashboard) {
        const nextWidgets = reorderDashboardWidgets(activeDashboard.widgets, draggingId, targetKey);
        persistDashboardWidgets(nextWidgets);
      }

      setDraggingId(null);
      setDragOverId(null);
    },
    [draggingId, activeDashboard, persistDashboardWidgets],
  );

  const handleDragEnd = useCallback(() => {
    setDraggingId(null);
    setDragOverId(null);
  }, []);

  const handleOpenAdvisor = useCallback((prefill?: string) => {
    setAdvisorSeedPrompt(prefill ?? '');
    setAdvisorOpen(true);
  }, []);

  if (dashboardQuery.isPending && !data) {
    return <DashboardCommandCenterSkeleton />;
  }

  if (dashboardQuery.isError && !data) {
    return (
      <ErrorState
        title="Could not load your financial command center"
        message={
          dashboardQuery.error instanceof Error
            ? dashboardQuery.error.message
            : 'Please verify your session and try again.'
        }
        onRetry={() => void dashboardQuery.refetch()}
      />
    );
  }

  const currency = data?.user.currency ?? DEFAULT_CURRENCY;

  const renderBuiltinContent = (
    widgetId: DashboardWidgetId,
    payload: DashboardOverviewResponse,
  ) => {
    switch (widgetId) {
      case 'kpi_summary':
        return (
          <KpiStripWidget
            kpis={payload.kpis}
            currency={currency}
            comparisonLabel={payload.period.comparisonLabel}
          />
        );
      case 'income_vs_expense':
        return (
          <IncomeVsExpenseWidget
            monthly={payload.incomeVsExpense.monthly}
            daily={payload.incomeVsExpense.daily}
            currency={currency}
          />
        );
      case 'expense_by_category':
        return (
          <ExpenseCategoryDonutWidget
            totalMinor={payload.expenseByCategory.totalMinor}
            items={payload.expenseByCategory.items}
            currency={currency}
          />
        );
      case 'cash_flow':
        return (
          <CashFlowWidget
            waterfall={payload.cashFlow.waterfall}
            netSavingsSeries={payload.cashFlow.netSavingsSeries}
            currency={currency}
          />
        );
      case 'spending_heatmap':
        return (
          <SpendingHeatmapWidget
            heatmap={payload.spendingPatterns.heatmap}
            weekdays={payload.spendingPatterns.weekdays}
            peakWeekday={payload.spendingPatterns.peakWeekday}
            currency={currency}
          />
        );
      case 'budget_progress':
        return (
          <BudgetProgressWidget
            monthKey={payload.budgets.monthKey}
            overBudgetCount={payload.budgets.overBudgetCount}
            warningCount={payload.budgets.warningCount}
            items={payload.budgets.items}
            currency={currency}
          />
        );
      case 'accounts_overview':
        return (
          <AccountsOverviewWidget
            accounts={payload.accountsOverview.accounts}
            netWorthTrend={payload.accountsOverview.netWorthTrend}
            currency={currency}
          />
        );
      case 'investments_snapshot':
        return <InvestmentsSnapshotWidget data={payload.investments} currency={currency} />;
      case 'lending_snapshot':
        return <LendingSnapshotWidget data={payload.lending} currency={currency} />;
      case 'group_expenses':
        return <GroupExpensesWidget data={payload.groupExpenses} currency={currency} />;
      case 'upcoming_bills':
        return (
          <UpcomingBillsWidget
            items={payload.upcoming.items}
            totalDueMinor={payload.upcoming.totalDueMinor}
            currency={currency}
          />
        );
      case 'recent_transactions':
        return <RecentTransactionsWidget items={payload.recentTransactions} />;
      case 'ai_insights':
        return <AiInsightWidget data={payload.aiInsights} onAskAi={handleOpenAdvisor} />;
      case 'health_score':
        return <HealthScoreWidget data={payload.healthScore} />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Mobile Pull-to-Refresh Indicator */}
      {pullDistance > 0 || refreshing ? (
        <div
          aria-live="polite"
          className="flex items-center justify-center gap-2 overflow-hidden text-xs text-fg-muted transition-all md:hidden"
          style={{ height: refreshing ? 36 : Math.min(44, pullDistance * 0.55) }}
        >
          <RefreshCw className={cn('h-3.5 w-3.5 text-accent', refreshing && 'animate-spin')} />
          <span>
            {refreshing
              ? 'Refreshing command center...'
              : readyToRelease
                ? 'Release to refresh'
                : 'Pull down to refresh'}
          </span>
        </div>
      ) : null}

      <GreetingHeader
        userName={data?.user.name ?? 'FinFlow User'}
        periodLabel={data?.period.label ?? 'Current Period'}
        range={range}
        customRange={customRange}
        isFetching={dashboardQuery.isFetching}
        hiddenCount={hiddenCount}
        onRangeChange={setRange}
        onCustomRangeChange={setCustomRange}
        onRefresh={() => void handleRefresh()}
        onOpenCustomize={() => setCustomizeOpen(true)}
        onOpenAdvisor={() => handleOpenAdvisor()}
      />

      <DashboardRemindersBanner />

      {dashboards.length > 0 ? (
        <DashboardTabsBar
          dashboards={dashboards}
          activeDashboardId={activeDashboard?.id ?? null}
          editMode={editMode}
          onSelectDashboard={(id) => {
            setSelectedDashboardId(id);
            setShowAllOnMobile(false);
          }}
          onToggleEditMode={() => setEditMode((prev) => !prev)}
          onOpenAddWidget={() => setAddWidgetOpen(true)}
        />
      ) : null}

      {editMode ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/35 bg-accent-soft/15 px-4 py-2.5 text-xs text-fg-secondary">
          <span>
            Edit Mode active — drag widgets by their grip handle to reorder, adjust column widths,
            or pin new charts from Insights Studio.
          </span>
          <Button variant="secondary" size="sm" onClick={() => setAddWidgetOpen(true)}>
            <Plus className="mr-1 h-3.5 w-3.5" />
            Add Widget
          </Button>
        </div>
      ) : null}

      <GettingStartedChecklist />

      <div data-tour="dashboard-main">
        {visibleWidgets.length === 0 ? (
          <EmptyState
            illustration="insightsChart"
            illustrationTone="accent"
            title="This dashboard has no visible widgets"
            description="Pin built-in financial panels or your custom Insights Studio charts to build this view."
            actionLabel="Add Widget"
            onAction={() => setAddWidgetOpen(true)}
          />
        ) : (
          <motion.div
            variants={stagger}
            initial="hidden"
            animate="visible"
            className="grid grid-cols-1 items-stretch gap-5 md:grid-cols-2 xl:grid-cols-12"
          >
            {visibleWidgets.map((widget) => {
              if (widget.kind === 'custom') {
                return (
                  <CustomChartWidget
                    key={widget.id}
                    widget={widget}
                    colSpanClass={getGridSpanClass(widget.w)}
                    dashboardRange={range}
                    dashboardFrom={filterParams.from}
                    dashboardTo={filterParams.to}
                    editMode={editMode}
                    dragging={draggingId === widget.id}
                    dragOver={dragOverId === widget.id}
                    onDragStart={handleDragStart}
                    onDragOver={handleDragOver}
                    onDrop={handleDrop}
                    onDragEnd={handleDragEnd}
                    onResize={handleResizeWidget}
                    onUpdateWidget={handleUpdateCustomWidget}
                    onRemove={handleRemoveCustomWidget}
                    onOpenFullscreen={setFullscreenChart}
                  />
                );
              }

              const builtinId = widget.refId as DashboardWidgetId;
              const meta = DASHBOARD_WIDGET_REGISTRY[builtinId];
              if (!meta) return null;

              const resizeControls = editMode ? (
                <div
                  className="inline-flex items-center rounded-lg border border-line bg-surface-subtle/50 p-0.5 font-mono text-[11px]"
                  role="group"
                  aria-label={`Resize ${meta.title}`}
                >
                  {([4, 6, 8, 12] as const).map((cols) => (
                    <button
                      key={cols}
                      type="button"
                      onClick={() => handleResizeWidget(widget.id, cols)}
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
              ) : null;

              return (
                <WidgetFrame
                  key={widget.id}
                  widgetId={builtinId}
                  title={widget.titleOverride || meta.title}
                  subtitle={meta.description}
                  headerRight={resizeControls}
                  colSpanClass={getGridSpanClass(widget.w)}
                  frameless={builtinId === 'kpi_summary'}
                  loading={dashboardQuery.isPending && !data}
                  skeleton={getWidgetSkeleton(builtinId)}
                  error={dashboardQuery.isError && !data ? 'Unable to load widget data.' : null}
                  onRetry={() => void dashboardQuery.refetch()}
                  onHide={handleHideBuiltinWidget}
                  dragging={draggingId === widget.id}
                  dragOver={dragOverId === widget.id}
                  onDragStart={(_id, event) => handleDragStart(widget.id, event)}
                  onDragOver={() => handleDragOver(widget.id)}
                  onDrop={() => handleDrop(widget.id)}
                  onDragEnd={handleDragEnd}
                >
                  {data ? renderBuiltinContent(builtinId, data) : getWidgetSkeleton(builtinId)}
                </WidgetFrame>
              );
            })}
          </motion.div>
        )}

        {cappedCount > 0 ? (
          <div className="mt-4 flex justify-center md:hidden">
            <Button variant="secondary" onClick={() => setShowAllOnMobile(true)}>
              <ChevronDown className="mr-1.5 h-4 w-4" />
              Show {cappedCount} more widget{cappedCount === 1 ? '' : 's'}
            </Button>
          </div>
        ) : null}
      </div>

      <CustomizeLayoutDrawer
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        order={order}
        hidden={hidden}
        saving={prefsMutation.isPending}
        onSaveLayout={persistLegacyLayout}
      />

      <AddWidgetDrawer
        open={addWidgetOpen}
        onClose={() => setAddWidgetOpen(false)}
        dashboard={activeDashboard}
        adding={addWidgetMutation.isPending}
        onAddWidget={(widget) => {
          if (!activeDashboard) return;
          addWidgetMutation.mutate({ dashboardId: activeDashboard.id, widget });
        }}
      />

      <ChartFullscreenModal
        chart={fullscreenChart}
        dashboards={dashboards}
        onClose={() => setFullscreenChart(null)}
      />

      <AiAdvisorDrawer
        key={`${advisorOpen ? 'open' : 'closed'}-${advisorSeedPrompt}`}
        open={advisorOpen}
        onClose={() => setAdvisorOpen(false)}
        range={range}
        from={filterParams.from}
        to={filterParams.to}
        periodLabel={data?.period.label ?? 'Current Period'}
        initialPrompt={advisorSeedPrompt}
      />
    </div>
  );
}
