'use client';

import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { EmptyState } from '@/components/common/empty-state';
import { Button } from '@/components/ui/button';
import type { CurrencyCode } from '@/constants/currencies';
import { ROUTES } from '@/constants/routes';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { InvestmentsSnapshotDTO } from '@/modules/dashboard/schema';

export interface InvestmentsSnapshotWidgetProps {
  data: InvestmentsSnapshotDTO;
  currency: CurrencyCode;
}

export function InvestmentsSnapshotWidget({ data, currency }: InvestmentsSnapshotWidgetProps) {
  if (data.holdingsCount === 0) {
    return (
      <div className="space-y-3">
        <EmptyState
          illustration="investmentGrowth"
          illustrationTone="gain"
          title="No holdings tracked yet"
          description="Add stocks, mutual funds, FDs, or gold in Investments to view live P&L and allocation."
          className="py-6"
        />
        <div className="flex justify-center">
          <Link href={ROUTES.INVESTMENTS}>
            <Button variant="secondary" size="sm">
              Open Investments
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const pnlPositive = data.totalPnlMinor >= 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-2.5 text-xs tabular-nums min-[360px]:grid-cols-3 sm:gap-3">
        <div className="min-w-0">
          <p className="text-fg-muted">Invested</p>
          <p className="mt-0.5 truncate text-sm font-semibold text-fg">
            {formatMoney(data.investedMinor, { currency, compact: true })}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-fg-muted">Current Value</p>
          <p className="mt-0.5 truncate text-sm font-semibold text-fg">
            {formatMoney(data.currentValueMinor, { currency, compact: true })}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-fg-muted">Total P&amp;L</p>
          <p
            className={cn(
              'mt-0.5 inline-flex items-center gap-0.5 text-sm font-semibold',
              pnlPositive ? 'text-gain' : 'text-loss',
            )}
          >
            {pnlPositive ? '+' : ''}
            {data.totalPnlPercent.toFixed(1)}%
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-2">
        <div className="h-36 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data.allocation}
                dataKey="valueMinor"
                nameKey="label"
                cx="50%"
                cy="50%"
                innerRadius={36}
                outerRadius={58}
                paddingAngle={2}
                isAnimationActive
                animationDuration={600}
              >
                {data.allocation.map((slice) => (
                  <Cell key={slice.assetType} fill={slice.color} stroke="none" />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--color-surface)',
                  borderColor: 'var(--color-line)',
                  borderRadius: '12px',
                  fontSize: '12px',
                }}
                formatter={(value: unknown) => [
                  formatMoney(Number(value ?? 0), { currency }),
                  'Value',
                ]}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="space-y-2 text-xs">
          {data.topGainer ? (
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-fg-muted">Top Gainer</span>
              <span className="inline-flex shrink-0 items-center gap-0.5 font-medium text-gain tabular-nums">
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                {data.topGainer.symbol} +{data.topGainer.pnlPercent.toFixed(1)}%
              </span>
            </div>
          ) : null}

          {data.topLoser ? (
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-fg-muted">Top Loser</span>
              <span className="inline-flex shrink-0 items-center gap-0.5 font-medium text-loss tabular-nums">
                <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                {data.topLoser.symbol} {data.topLoser.pnlPercent.toFixed(1)}%
              </span>
            </div>
          ) : null}

          <div className="space-y-1 border-t border-line pt-1">
            {data.allocation.slice(0, 3).map((slice) => (
              <div key={slice.assetType} className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 truncate text-fg-secondary">
                  <span
                    className="h-2 w-2 shrink-0 rounded-xs"
                    style={{ backgroundColor: slice.color }}
                    aria-hidden="true"
                  />
                  {slice.label}
                </span>
                <span className="text-fg-muted tabular-nums">{slice.sharePercent.toFixed(0)}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
