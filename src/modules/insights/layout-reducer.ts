import {
  DASHBOARD_WIDGET_REGISTRY,
  DEFAULT_DASHBOARD_WIDGET_ORDER,
  type DashboardWidgetId,
} from '@/constants/dashboard';
import { INSIGHTS_LIMITS } from '@/constants/insights';
import type { DashboardWidgetConfig } from './schema';

/**
 * Generates the default Overview dashboard widget list from FinFlow's built-in widget registry.
 */
export function buildDefaultOverviewWidgets(
  order: readonly DashboardWidgetId[] = DEFAULT_DASHBOARD_WIDGET_ORDER,
  hidden: readonly DashboardWidgetId[] = [],
): DashboardWidgetConfig[] {
  const hiddenSet = new Set(hidden);
  let cursorX = 0;
  let cursorY = 0;

  return order.map((widgetId, idx) => {
    const meta = DASHBOARD_WIDGET_REGISTRY[widgetId];
    const w = meta.desktopSpan;
    const h = widgetId === 'kpi_summary' ? 2 : widgetId === 'recent_transactions' ? 5 : 4;

    if (cursorX + w > 12) {
      cursorX = 0;
      cursorY += 4;
    }

    const widget: DashboardWidgetConfig = {
      id: `builtin-${widgetId}`,
      kind: 'builtin',
      refId: widgetId,
      x: cursorX,
      y: cursorY,
      w,
      h,
      order: idx,
      titleOverride: null,
      rangeMode: 'inherit',
      refreshSeconds: 0,
      hidden: hiddenSet.has(widgetId),
    };

    cursorX += w;
    if (cursorX >= 12) {
      cursorX = 0;
      cursorY += h;
    }

    return widget;
  });
}

/**
 * Reorders widgets by moving sourceId to targetId's position and re-indexing orders sequentially.
 */
export function reorderDashboardWidgets(
  widgets: readonly DashboardWidgetConfig[],
  sourceId: string,
  targetId: string,
): DashboardWidgetConfig[] {
  if (sourceId === targetId) return [...widgets];
  const sorted = [...widgets].sort((a, b) => a.order - b.order);
  const fromIdx = sorted.findIndex((w) => w.id === sourceId);
  const toIdx = sorted.findIndex((w) => w.id === targetId);
  if (fromIdx === -1 || toIdx === -1) return sorted;

  const [moved] = sorted.splice(fromIdx, 1);
  sorted.splice(toIdx, 0, moved);
  return sorted.map((widget, idx) => ({ ...widget, order: idx }));
}

/**
 * Resizes a widget's 12-column desktop width (clamped 3..12) and row height (clamped 2..8).
 */
export function resizeDashboardWidget(
  widgets: readonly DashboardWidgetConfig[],
  widgetId: string,
  nextW: number,
  nextH?: number,
): DashboardWidgetConfig[] {
  const clampedW = Math.min(12, Math.max(3, Math.round(nextW)));
  const clampedH = nextH === undefined ? undefined : Math.min(8, Math.max(2, Math.round(nextH)));
  return widgets.map((widget) => {
    if (widget.id !== widgetId) return widget;
    return {
      ...widget,
      w: clampedW,
      h: clampedH ?? widget.h,
      x: Math.min(widget.x, Math.max(0, 12 - clampedW)),
    };
  });
}

/**
 * Appends a built-in or custom chart widget to a layout if not already present and within limits.
 */
export function addWidgetToLayout(
  widgets: readonly DashboardWidgetConfig[],
  incoming: Omit<DashboardWidgetConfig, 'id' | 'x' | 'y' | 'order' | 'hidden'> & { id?: string },
): { widgets: DashboardWidgetConfig[]; added: DashboardWidgetConfig } {
  if (widgets.length >= INSIGHTS_LIMITS.MAX_WIDGETS_PER_DASHBOARD) {
    throw new Error(
      `A dashboard can hold at most ${INSIGHTS_LIMITS.MAX_WIDGETS_PER_DASHBOARD} widgets.`,
    );
  }

  const existing = widgets.find(
    (w) => w.kind === incoming.kind && w.refId === incoming.refId,
  );
  if (existing) {
    const restored = widgets.map((w) =>
      w.id === existing.id
        ? {
            ...w,
            hidden: false,
            titleOverride: incoming.titleOverride ?? w.titleOverride,
            rangeMode: incoming.rangeMode ?? w.rangeMode,
            refreshSeconds: incoming.refreshSeconds ?? w.refreshSeconds,
          }
        : w,
    );
    return {
      widgets: restored,
      added: restored.find((w) => w.id === existing.id)!,
    };
  }

  const maxY = widgets.reduce((acc, w) => Math.max(acc, w.y + w.h), 0);
  const newWidget: DashboardWidgetConfig = {
    id: incoming.id ?? `${incoming.kind}-${incoming.refId}-${Date.now().toString(36)}`,
    kind: incoming.kind,
    refId: incoming.refId,
    x: 0,
    y: maxY,
    w: Math.min(12, Math.max(3, incoming.w)),
    h: Math.min(8, Math.max(2, incoming.h)),
    order: widgets.length,
    titleOverride: incoming.titleOverride ?? null,
    rangeMode: incoming.rangeMode,
    refreshSeconds: incoming.refreshSeconds,
    hidden: false,
  };

  return {
    widgets: [...widgets, newWidget],
    added: newWidget,
  };
}

/**
 * Removes a widget by id and compacts sequential ordering.
 */
export function removeWidgetFromLayout(
  widgets: readonly DashboardWidgetConfig[],
  widgetId: string,
): DashboardWidgetConfig[] {
  return widgets
    .filter((w) => w.id !== widgetId)
    .sort((a, b) => a.order - b.order)
    .map((w, idx) => ({ ...w, order: idx }));
}

/**
 * Updates per-widget properties (title override, range mode, refresh interval, visibility).
 */
export function updateWidgetInLayout(
  widgets: readonly DashboardWidgetConfig[],
  widgetId: string,
  patch: Partial<Pick<DashboardWidgetConfig, 'titleOverride' | 'rangeMode' | 'refreshSeconds' | 'hidden' | 'w' | 'h'>>,
): DashboardWidgetConfig[] {
  return widgets.map((w) => (w.id === widgetId ? { ...w, ...patch } : w));
}

/**
 * Computes responsive breakpoint layouts (mobile 1-col, tablet 2-col, desktop 12-col).
 */
export function deriveBreakpointLayouts(widgets: readonly DashboardWidgetConfig[]) {
  const ordered = [...widgets].filter((w) => !w.hidden).sort((a, b) => a.order - b.order);

  const mobile = ordered.map((w, idx) => ({
    id: w.id,
    x: 0,
    y: idx * 4,
    w: 1 as const,
    h: w.h,
    order: idx,
  }));

  const tablet = ordered.map((w, idx) => {
    const span = w.w >= 7 ? 2 : 1;
    return {
      id: w.id,
      x: span === 2 ? 0 : idx % 2,
      y: Math.floor(idx / 2) * 4,
      w: span,
      h: w.h,
      order: idx,
    };
  });

  const desktop = ordered.map((w, idx) => ({
    id: w.id,
    x: w.x,
    y: w.y,
    w: w.w,
    h: w.h,
    order: idx,
  }));

  return { mobile, tablet, desktop };
}

/**
 * Enforces mobile viewport performance cap (max 12 visible widgets at once on mobile).
 */
export function selectVisibleWidgetsForViewport(
  widgets: readonly DashboardWidgetConfig[],
  isMobile: boolean,
  showAllOnMobile = false,
): { visible: DashboardWidgetConfig[]; cappedCount: number } {
  const active = [...widgets].filter((w) => !w.hidden).sort((a, b) => a.order - b.order);
  if (!isMobile || showAllOnMobile || active.length <= INSIGHTS_LIMITS.MAX_MOBILE_VISIBLE_WIDGETS) {
    return { visible: active, cappedCount: 0 };
  }
  return {
    visible: active.slice(0, INSIGHTS_LIMITS.MAX_MOBILE_VISIBLE_WIDGETS),
    cappedCount: active.length - INSIGHTS_LIMITS.MAX_MOBILE_VISIBLE_WIDGETS,
  };
}
