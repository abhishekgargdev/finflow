'use client';

import { ArrowDown, ArrowUp, Eye, EyeOff, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import {
  DASHBOARD_WIDGET_REGISTRY,
  DEFAULT_DASHBOARD_WIDGET_ORDER,
  type DashboardWidgetId,
} from '@/constants/dashboard';
import { cn } from '@/lib/utils';

export interface CustomizeLayoutDrawerProps {
  open: boolean;
  onClose: () => void;
  order: readonly DashboardWidgetId[];
  hidden: readonly DashboardWidgetId[];
  saving: boolean;
  onSaveLayout: (nextOrder: DashboardWidgetId[], nextHidden: DashboardWidgetId[]) => void;
}

export function CustomizeLayoutDrawer({
  open,
  onClose,
  order,
  hidden,
  saving,
  onSaveLayout,
}: CustomizeLayoutDrawerProps) {
  const hiddenSet = new Set(hidden);

  const handleMove = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= order.length) return;
    const nextOrder = [...order];
    const [moved] = nextOrder.splice(index, 1);
    if (!moved) return;
    nextOrder.splice(targetIndex, 0, moved);
    onSaveLayout(nextOrder, [...hidden]);
  };

  const handleToggleVisible = (widgetId: DashboardWidgetId) => {
    const nextHidden = hiddenSet.has(widgetId)
      ? hidden.filter((id) => id !== widgetId)
      : [...hidden, widgetId];
    onSaveLayout([...order], nextHidden);
  };

  const handleReset = () => {
    onSaveLayout([...DEFAULT_DASHBOARD_WIDGET_ORDER], []);
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Customize Dashboard"
      description="Show, hide, or reorder command center widgets. You can also drag cards directly on desktop."
      footer={
        <div className="w-full flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            disabled={saving}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
          >
            Reset Default
          </Button>
          <Button type="button" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      }
    >
      <ul className="space-y-2">
        {order.map((widgetId, idx) => {
          const meta = DASHBOARD_WIDGET_REGISTRY[widgetId];
          const isHidden = hiddenSet.has(widgetId);

          return (
            <li
              key={widgetId}
              className={cn(
                'rounded-xl border border-line px-3 py-2.5 flex items-center justify-between gap-2 transition-colors',
                isHidden ? 'bg-surface-subtle/25 opacity-70' : 'bg-surface-subtle/60',
              )}
            >
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-fg truncate">{meta.title}</p>
                <p className="text-[11px] text-fg-muted truncate">{meta.description}</p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0 || saving}
                  onClick={() => handleMove(idx, -1)}
                  aria-label={`Move ${meta.title} up`}
                  className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface disabled:opacity-35 transition-colors cursor-pointer"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === order.length - 1 || saving}
                  onClick={() => handleMove(idx, 1)}
                  aria-label={`Move ${meta.title} down`}
                  className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface disabled:opacity-35 transition-colors cursor-pointer"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleToggleVisible(widgetId)}
                  aria-label={isHidden ? `Show ${meta.title}` : `Hide ${meta.title}`}
                  className={cn(
                    'h-8 w-8 rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer',
                    isHidden
                      ? 'text-fg-muted hover:text-fg hover:bg-surface'
                      : 'text-accent bg-accent-soft/50 hover:bg-accent-soft',
                  )}
                >
                  {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </Drawer>
  );
}
