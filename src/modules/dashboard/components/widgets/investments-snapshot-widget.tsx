'use client';

import Link from 'next/link';
import { ArrowDownRight, ArrowUpRight, TrendingUp } from 'lucide-react';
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
      <div className="grid grid-cols-3 gap-3 text-xs tabular-nums">
        <div>
          <p className="text-fg-muted">Invested</p>
          <p className="text-sm font-semibold text-fg mt-0.5">
            {formatMoney(data.investedMinor, { currency, compact: true })}
          </p>
        </div>
        <div>
          <p className="text-fg-muted">Current Value</p>
          <p className="text-sm font-semibold text-fg mt-0.5">
            {formatMoney(data.currentValueMinor, { currency, compact: true })}
          </p>
        </div>
        <div>
          <p className="text-fg-muted">Total P&amp;L</p>
          <p
            className={cn(
              'text-sm font-semibold mt-0.5 inline-flex items-center gap-0.5',
              pnlPositive ? 'text-gain' : 'text-loss',
            )}
          >
            {pnlPositive ? '+' : ''}
            {data.totalPnlPercent.toFixed(1)}%
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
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
              <span className="text-fg-muted truncate">Top Gainer</span>
              <span className="inline-flex items-center gap-0.5 font-medium text-gain tabular-nums shrink-0">
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                {data.topGainer.symbol} +{data.topGainer.pnlPercent.toFixed(1)}%
              </span>
            </div>
          ) : null}

          {data.topLoser ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-fg-muted truncate">Top Loser</span>
              <span className="inline-flex items-center gap-0.5 font-medium text-loss tabular-nums shrink-0">
                <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                {data.topLoser.symbol} {data.topLoser.pnlPercent.toFixed(1)}%
              </span>
            </div>
          ) : null}

          <div className="pt-1 border-t border-line space-y-1">
            {data.allocation.slice(0, 3).map((slice) => (
              <div key={slice.assetType} className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-fg-secondary truncate">
                  <span
                    className="h-2 w-2 rounded-xs shrink-0"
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
