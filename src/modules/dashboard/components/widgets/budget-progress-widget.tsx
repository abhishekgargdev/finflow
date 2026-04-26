'use client';

import Link from 'next/link';
import { AlertTriangle, ArrowRight, PiggyBank } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import type { CurrencyCode } from '@/constants/currencies';
import { ROUTES } from '@/constants/routes';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { DashboardBudgetRingDTO } from '@/modules/dashboard/schema';

export interface BudgetProgressWidgetProps {
  monthKey: string;
  overBudgetCount: number;
  warningCount: number;
  items: readonly DashboardBudgetRingDTO[];
  currency: CurrencyCode;
}

function MiniProgressRing({
  percent,
  status,
}: {
  percent: number;
  status: DashboardBudgetRingDTO['status'];
}) {
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, percent));
  const offset = circumference - (clamped / 100) * circumference;

  const strokeClass =
    status === 'exceeded'
      ? 'stroke-loss'
      : status === 'warning'
        ? 'stroke-warning'
        : 'stroke-gain';

  return (
    <div className="relative h-14 w-14 shrink-0 flex items-center justify-center">
      <svg className="h-14 w-14 -rotate-90" viewBox="0 0 56 56" aria-hidden="true">
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          strokeWidth="5"
          className="stroke-surface-subtle"
        />
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={cn('transition-all duration-500', strokeClass)}
        />
      </svg>
      <span className="absolute text-[11px] font-semibold text-fg tabular-nums">
        {Math.round(percent)}%
      </span>
    </div>
  );
}

export function BudgetProgressWidget({
  monthKey,
  overBudgetCount,
  warningCount,
  items,
  currency,
}: BudgetProgressWidgetProps) {
  if (items.length === 0) {
    return (
      <EmptyState
        illustration="goalTarget"
        illustrationTone="warning"
        title="No monthly budgets set"
        description="Create overall or category limits to monitor progress rings and 80% / 100% alerts."
        className="py-8"
      />
    );
  }

  return (
    <div className="space-y-4">
      {overBudgetCount > 0 || warningCount > 0 ? (
        <div className="rounded-xl border border-loss/35 bg-loss-soft/50 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
          <span className="inline-flex items-center gap-2 text-fg font-medium">
            <AlertTriangle className="h-4 w-4 text-loss shrink-0" aria-hidden="true" />
            {overBudgetCount > 0
              ? `${overBudgetCount} budget(s) exceeded in ${monthKey}`
              : `${warningCount} budget(s) nearing monthly limit`}
          </span>
          <Link
            href={ROUTES.BUDGETS}
            className="text-accent hover:underline whitespace-nowrap shrink-0 inline-flex items-center gap-1"
          >
            Review <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {items.slice(0, 6).map((budget) => (
          <div
            key={budget.id}
            className="rounded-xl border border-line bg-surface-subtle/40 p-3 flex items-center gap-3 min-w-0"
          >
            <MiniProgressRing percent={budget.percentUsed} status={budget.status} />
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-xs font-semibold text-fg truncate">{budget.label}</p>
              <p className="text-xs text-fg-secondary tabular-nums truncate">
                {formatMoney(budget.spentMinor, { currency, hideDecimals: true })} /{' '}
                {formatMoney(budget.limitMinor, { currency, hideDecimals: true })}
              </p>
              <p
                className={cn(
                  'text-[11px] tabular-nums',
                  budget.overBudgetMinor > 0 ? 'text-loss font-medium' : 'text-fg-muted',
                )}
              >
                {budget.overBudgetMinor > 0
                  ? `Over by ${formatMoney(budget.overBudgetMinor, { currency, hideDecimals: true })}`
                  : `${formatMoney(budget.remainingMinor, { currency, hideDecimals: true })} remaining`}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
