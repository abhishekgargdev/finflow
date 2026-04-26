'use client';

import { BarChart3 } from 'lucide-react';
import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '@/components/common/empty-state';
import type { CurrencyCode } from '@/constants/currencies';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { IncomeExpensePointDTO } from '@/modules/dashboard/schema';

export interface IncomeVsExpenseWidgetProps {
  monthly: readonly IncomeExpensePointDTO[];
  daily: readonly IncomeExpensePointDTO[];
  currency: CurrencyCode;
}

export function IncomeVsExpenseWidget({
  monthly,
  daily,
  currency,
}: IncomeVsExpenseWidgetProps) {
  const [granularity, setGranularity] = useState<'monthly' | 'daily'>(
    monthly.length >= 2 ? 'monthly' : 'daily',
  );
  const [chartType, setChartType] = useState<'area' | 'bar'>('area');

  const data = granularity === 'monthly' ? [...monthly] : [...daily];

  if (data.length === 0) {
    return (
      <EmptyState
        illustration="insightsChart"
        illustrationTone="info"
        title="No cash flow recorded yet"
        description="Log income or expenses in this date range to visualize inflows vs outflows."
        className="py-10"
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-4 text-xs text-fg-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-gain" aria-hidden="true" />
            Income
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-loss" aria-hidden="true" />
            Expenses
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-surface-subtle p-0.5 border border-line">
            {(['monthly', 'daily'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setGranularity(mode)}
                className={cn(
                  'px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer capitalize',
                  granularity === mode
                    ? 'bg-surface text-fg shadow-xs'
                    : 'text-fg-muted hover:text-fg',
                )}
              >
                {mode}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-lg bg-surface-subtle p-0.5 border border-line">
            {(['area', 'bar'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => setChartType(kind)}
                className={cn(
                  'px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer capitalize',
                  chartType === kind
                    ? 'bg-surface text-fg shadow-xs'
                    : 'text-fg-muted hover:text-fg',
                )}
              >
                {kind}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {chartType === 'area' ? (
            <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="dashIncomeGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22C55E" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#22C55E" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="dashExpenseGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#FB7185" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#FB7185" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: 'var(--color-fg-muted)' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(val: number) =>
                  formatMoney(val, { currency, compact: true, hideDecimals: true })
                }
                tick={{ fontSize: 11, fill: 'var(--color-fg-muted)' }}
                axisLine={false}
                tickLine={false}
                width={64}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--color-surface)',
                  borderColor: 'var(--color-line)',
                  borderRadius: '12px',
                  fontSize: '12px',
                }}
                formatter={(value: unknown, name: unknown) => [
                  formatMoney(Number(value ?? 0), { currency }),
                  name === 'incomeMinor' ? 'Income' : 'Expenses',
                ]}
              />
              <Area
                type="monotone"
                dataKey="incomeMinor"
                stroke="#22C55E"
                strokeWidth={2}
                fill="url(#dashIncomeGrad)"
                isAnimationActive
                animationDuration={650}
              />
              <Area
                type="monotone"
                dataKey="expenseMinor"
                stroke="#FB7185"
                strokeWidth={2}
                fill="url(#dashExpenseGrad)"
                isAnimationActive
                animationDuration={650}
              />
            </AreaChart>
          ) : (
            <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: 'var(--color-fg-muted)' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(val: number) =>
                  formatMoney(val, { currency, compact: true, hideDecimals: true })
                }
                tick={{ fontSize: 11, fill: 'var(--color-fg-muted)' }}
                axisLine={false}
                tickLine={false}
                width={64}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--color-surface)',
                  borderColor: 'var(--color-line)',
                  borderRadius: '12px',
                  fontSize: '12px',
                }}
                formatter={(value: unknown, name: unknown) => [
                  formatMoney(Number(value ?? 0), { currency }),
                  name === 'incomeMinor' ? 'Income' : 'Expenses',
                ]}
              />
              <Bar
                dataKey="incomeMinor"
                fill="#22C55E"
                radius={[6, 6, 0, 0]}
                isAnimationActive
                animationDuration={600}
              />
              <Bar
                dataKey="expenseMinor"
                fill="#FB7185"
                radius={[6, 6, 0, 0]}
                isAnimationActive
                animationDuration={600}
              />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
