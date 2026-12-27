'use client';

import {
  CalendarDays,
  CalendarRange,
  Flame,
  Gauge,
  Receipt,
} from 'lucide-react';
import { ErrorState } from '@/components/common/error-state';
import { StatCard } from '@/components/common/stat-card';
import { formatDate } from '@/lib/date';
import { formatMoney } from '@/lib/money';
import { ExpenseSummarySkeleton } from '@/modules/expenses/components/expenses-skeleton';
import type { ExpenseSummaryResponse } from '@/modules/expenses/schema';

export interface ExpenseSummaryHeaderProps {
  summary: ExpenseSummaryResponse | undefined;
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string;
  onRetry: () => void;
  onSelectCategory?: (categoryId: string) => void;
}

export function ExpenseSummaryHeader({
  summary,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  onSelectCategory,
}: ExpenseSummaryHeaderProps) {
  if (isLoading) {
    return <ExpenseSummarySkeleton />;
  }

  if (isError || !summary) {
    return (
      <ErrorState
        title="Could not load expense summary"
        message={errorMessage ?? 'Unable to aggregate your expense metrics right now.'}
        onRetry={onRetry}
      />
    );
  }

  return (
    <section aria-label="Expense summary" className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <StatCard
          label="Today"
          value={summary.todayMinor}
          format="currency"
          currency={summary.currency}
          subtitle="UTC calendar day"
          icon={<Receipt className="h-4 w-4 text-loss" />}
        />
        <StatCard
          label="This Week"
          value={summary.weekMinor}
          format="currency"
          currency={summary.currency}
          subtitle="Monday to Sunday"
          icon={<CalendarRange className="h-4 w-4 text-accent" />}
        />
        <StatCard
          label="This Month"
          value={summary.monthMinor}
          format="currency"
          currency={summary.currency}
          subtitle={`${summary.monthCount} ${summary.monthCount === 1 ? 'expense' : 'expenses'} in ${summary.monthKey}`}
          icon={<CalendarDays className="h-4 w-4 text-loss" />}
        />
        <StatCard
          label="Daily Average"
          value={summary.dailyAverageMinor}
          format="currency"
          currency={summary.currency}
          subtitle="Average spend per day"
          icon={<Gauge className="h-4 w-4 text-warning" />}
        />
        <StatCard
          label="Biggest Expense"
          value={summary.biggestExpense?.amountMinor ?? 0}
          format="currency"
          currency={summary.currency}
          subtitle={
            summary.biggestExpense
              ? `${summary.biggestExpense.merchant} · ${formatDate(summary.biggestExpense.date, { style: 'short' })}`
              : 'No expenses this month'
          }
          icon={<Flame className="h-4 w-4 text-loss" />}
        />
      </div>

      {summary.topCategories.length > 0 ? (
        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-fg">Top Spending Categories</h2>
            <p className="text-xs text-fg-muted tabular-nums">
              {summary.monthKey} · Click any category to filter
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
            {summary.topCategories.map((item) => (
              <button
                key={item.categoryId}
                type="button"
                onClick={() => onSelectCategory?.(item.categoryId)}
                className="text-left rounded-xl border border-line bg-surface-subtle/50 hover:border-accent/50 hover:bg-surface-subtle p-3 transition-colors cursor-pointer space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-fg truncate">
                    {item.categoryName}
                  </span>
                  <span className="text-xs text-fg-muted tabular-nums shrink-0">
                    {item.sharePercent.toFixed(0)}%
                  </span>
                </div>
                <p className="text-sm font-semibold text-fg tabular-nums">
                  {formatMoney(item.totalMinor, { currency: summary.currency })}
                </p>
                <div className="h-1.5 w-full rounded-full bg-surface overflow-hidden">
                  <div
                    className="h-full rounded-full bg-accent transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(4, item.sharePercent))}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
