'use client';

import { PieChart as PieChartIcon } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { EmptyState } from '@/components/common/empty-state';
import type { CurrencyCode } from '@/constants/currencies';
import { formatMoney } from '@/lib/money';
import type { CategorySpendSliceDTO } from '@/modules/dashboard/schema';

export interface ExpenseCategoryDonutWidgetProps {
  totalMinor: number;
  items: readonly CategorySpendSliceDTO[];
  currency: CurrencyCode;
}

export function ExpenseCategoryDonutWidget({
  totalMinor,
  items,
  currency,
}: ExpenseCategoryDonutWidgetProps) {
  if (items.length === 0 || totalMinor <= 0) {
    return (
      <EmptyState
        illustration="expense"
        illustrationTone="loss"
        title="No categorized expenses"
        description="Log expenses in this period to view your spending distribution."
        className="py-10"
      />
    );
  }

  const slices = items.slice(0, 6);

  return (
    <div className="space-y-4">
      <div className="relative h-52 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={[...slices]}
              dataKey="totalMinor"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={58}
              outerRadius={84}
              paddingAngle={2}
              isAnimationActive
              animationDuration={650}
            >
              {slices.map((slice) => (
                <Cell key={slice.categoryId} fill={slice.color} stroke="none" />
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
                'Spent',
              ]}
            />
          </PieChart>
        </ResponsiveContainer>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          <span className="text-[11px] text-fg-muted">Total Spent</span>
          <span className="text-base font-semibold text-fg tabular-nums">
            {formatMoney(totalMinor, { currency, compact: totalMinor >= 100_000_00 })}
          </span>
        </div>
      </div>

      <ul className="space-y-2 text-xs">
        {slices.map((slice) => (
          <li key={slice.categoryId} className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 min-w-0 text-fg-secondary">
              <span
                className="h-2.5 w-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: slice.color }}
                aria-hidden="true"
              />
              <span className="truncate">{slice.name}</span>
            </span>
            <span className="tabular-nums shrink-0 text-fg font-medium">
              {formatMoney(slice.totalMinor, { currency, hideDecimals: true })}{' '}
              <span className="text-fg-muted font-normal">({slice.sharePercent.toFixed(0)}%)</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
