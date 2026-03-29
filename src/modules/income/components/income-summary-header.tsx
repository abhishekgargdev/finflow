'use client';

import dynamic from 'next/dynamic';
import { Award, Calendar, TrendingUp } from 'lucide-react';
import { StatCard } from '@/components/common/stat-card';
import { Card } from '@/components/ui/card';
import { Skeleton, StatCardSkeleton } from '@/components/ui/skeleton';
import type { CurrencyCode } from '@/constants/currencies';
import { formatMoney } from '@/lib/money';
import type { IncomeSummaryResponse } from '@/modules/income/schema';

const IncomeSparkline = dynamic(
  () => import('@/modules/income/components/income-sparkline').then((m) => m.IncomeSparkline),
  {
    ssr: false,
    loading: () => <Skeleton className="h-16 w-full rounded-lg" />,
  },
);

export interface IncomeSummaryHeaderProps {
  summary: IncomeSummaryResponse | undefined;
  currency: CurrencyCode;
  loading?: boolean;
}

export function IncomeSummaryHeader({
  summary,
  currency,
  loading = false,
}: IncomeSummaryHeaderProps) {
  if (loading || !summary) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>
    );
  }

  const displayCurrency = summary.currency ?? currency;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <StatCard
        label="This Month"
        value={summary.thisMonthMinor}
        format="currency"
        currency={displayCurrency}
        deltaPercent={summary.changePercent}
        deltaLabel="vs last month"
        icon={<TrendingUp className="h-4 w-4 text-gain" />}
      />

      <StatCard
        label="Last Month"
        value={summary.lastMonthMinor}
        format="currency"
        currency={displayCurrency}
        subtitle={`${summary.thisMonthCount} received entries this month`}
        icon={<Calendar className="h-4 w-4" />}
      />

      <Card variant="glass" padding="md" className="flex flex-col justify-between gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-fg-muted">Top Source</span>
          <span className="h-9 w-9 rounded-xl bg-surface-subtle text-fg-secondary flex items-center justify-center shrink-0">
            <Award className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>
        {summary.topSource ? (
          <div className="space-y-0.5 min-w-0">
            <p className="text-lg font-bold text-fg truncate" title={summary.topSource.title}>
              {summary.topSource.title}
            </p>
            <p className="text-xs text-fg-muted tabular-nums">
              {formatMoney(summary.topSource.totalMinor, { currency: displayCurrency })} ·{' '}
              {summary.topSource.count}{' '}
              {summary.topSource.count === 1 ? 'deposit' : 'deposits'}
            </p>
          </div>
        ) : (
          <div className="space-y-0.5">
            <p className="text-base font-semibold text-fg-muted">No source yet</p>
            <p className="text-xs text-fg-muted">Add income to identify top source</p>
          </div>
        )}
      </Card>

      <Card variant="glass" padding="md" className="flex flex-col justify-between gap-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-fg-muted">6-Month Trend</p>
            <p className="text-[11px] text-fg-muted mt-0.5 tabular-nums">
              {summary.recurringActiveCount} recurring{' '}
              {summary.recurringActiveCount === 1 ? 'rule' : 'rules'} active
            </p>
          </div>
          <span className="text-xs font-semibold text-gain tabular-nums">
            {summary.changePercent >= 0 ? `+${summary.changePercent}%` : `${summary.changePercent}%`}
          </span>
        </div>
        <IncomeSparkline data={summary.sparkline} currency={displayCurrency} />
      </Card>
    </div>
  );
}
