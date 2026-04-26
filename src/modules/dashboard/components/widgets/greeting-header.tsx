'use client';

import { RefreshCw, SlidersHorizontal, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import {
  DASHBOARD_RANGE_LABELS,
  DASHBOARD_RANGES,
  type DashboardRange,
} from '@/constants/dashboard';
import type { DateRangeValue } from '@/lib/date';
import { cn } from '@/lib/utils';

export interface GreetingHeaderProps {
  userName: string;
  periodLabel: string;
  range: DashboardRange;
  customRange: DateRangeValue;
  isFetching: boolean;
  hiddenCount: number;
  onRangeChange: (next: DashboardRange) => void;
  onCustomRangeChange: (next: DateRangeValue) => void;
  onRefresh: () => void;
  onOpenCustomize: () => void;
  onOpenAdvisor: () => void;
}

function getTimeOfDayGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function GreetingHeader({
  userName,
  periodLabel,
  range,
  customRange,
  isFetching,
  hiddenCount,
  onRangeChange,
  onCustomRangeChange,
  onRefresh,
  onOpenCustomize,
  onOpenAdvisor,
}: GreetingHeaderProps) {
  const firstName = userName.trim().split(/\s+/)[0] || 'there';

  return (
    <header className="flex flex-col gap-4">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-fg text-balance">
            {getTimeOfDayGreeting()}, {firstName}
          </h1>
          <p className="text-sm text-fg-muted">
            Financial command center · <span className="text-fg-secondary font-medium">{periodLabel}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onOpenAdvisor}
            leftIcon={<Sparkles className="h-3.5 w-3.5 text-accent" />}
            className="whitespace-nowrap shrink-0"
          >
            Ask AI
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onOpenCustomize}
            leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />}
            className="whitespace-nowrap shrink-0"
          >
            Customize{hiddenCount > 0 ? ` (${hiddenCount} hidden)` : ''}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onRefresh}
            disabled={isFetching}
            leftIcon={
              <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
            }
            className="whitespace-nowrap shrink-0"
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Date Range Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Dashboard date range"
          className="inline-flex items-center gap-1 rounded-xl bg-surface-subtle p-1 border border-line overflow-x-auto max-w-full"
        >
          {DASHBOARD_RANGES.map((item) => {
            const active = item === range;
            return (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onRangeChange(item)}
                className={cn(
                  'min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer',
                  active
                    ? 'bg-surface text-fg shadow-sm border border-line'
                    : 'text-fg-muted hover:text-fg',
                )}
              >
                {DASHBOARD_RANGE_LABELS[item]}
              </button>
            );
          })}
        </div>

        {range === 'custom' ? (
          <DateRangePicker value={customRange} onChange={onCustomRangeChange} />
        ) : null}
      </div>
    </header>
  );
}
