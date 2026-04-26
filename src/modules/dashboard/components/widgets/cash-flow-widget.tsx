'use client';

import { Activity } from 'lucide-react';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '@/components/common/empty-state';
import type { CurrencyCode } from '@/constants/currencies';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import type {
  CashFlowWaterfallStepDTO,
  IncomeExpensePointDTO,
} from '@/modules/dashboard/schema';

export interface CashFlowWidgetProps {
  waterfall: readonly CashFlowWaterfallStepDTO[];
  netSavingsSeries: readonly IncomeExpensePointDTO[];
  currency: CurrencyCode;
}

export function CashFlowWidget({
  waterfall,
  netSavingsSeries,
  currency,
}: CashFlowWidgetProps) {
  const [mode, setMode] = useState<'waterfall' | 'net_savings'>('waterfall');

  if (waterfall.length === 0 && netSavingsSeries.length === 0) {
    return (
      <EmptyState
        illustration="insightsChart"
        illustrationTone="gain"
        title="No cash flow trajectory yet"
        description="Once inflows and expenses are recorded, your waterfall and net savings trend appear here."
        className="py-10"
      />
    );
  }

  const waterfallRows = waterfall.map((step) => ({
    label: step.label,
    base: step.rangeStartMinor,
    span: Math.max(1, step.rangeEndMinor - step.rangeStartMinor),
    amountMinor: step.amountMinor,
    kind: step.kind,
  }));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end">
        <div className="inline-flex rounded-lg bg-surface-subtle p-0.5 border border-line">
          <button
            type="button"
            onClick={() => setMode('waterfall')}
            className={cn(
              'px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer',
              mode === 'waterfall' ? 'bg-surface text-fg shadow-xs' : 'text-fg-muted hover:text-fg',
            )}
          >
            Waterfall
          </button>
          <button
            type="button"
            onClick={() => setMode('net_savings')}
            className={cn(
              'px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer',
              mode === 'net_savings'
                ? 'bg-surface text-fg shadow-xs'
                : 'text-fg-muted hover:text-fg',
            )}
          >
            Net Savings Line
          </button>
        </div>
      </div>

      <div className="h-60 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {mode === 'waterfall' ? (
            <BarChart data={waterfallRows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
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
              <ReferenceLine y={0} stroke="rgba(148,163,184,0.35)" />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--color-surface)',
                  borderColor: 'var(--color-line)',
                  borderRadius: '12px',
                  fontSize: '12px',
                }}
                formatter={(_value: unknown, _name: unknown, item: { payload?: { amountMinor?: number } }) => [
                  formatMoney(item.payload?.amountMinor ?? 0, { currency, showSign: true }),
                  'Flow',
                ]}
              />
              <Bar dataKey="base" stackId="wf" fill="transparent" isAnimationActive={false} />
              <Bar dataKey="span" stackId="wf" radius={[6, 6, 6, 6]} isAnimationActive animationDuration={600}>
                {waterfallRows.map((entry, idx) => {
                  const fill =
                    entry.kind === 'income'
                      ? '#22C55E'
                      : entry.kind === 'expense'
                        ? '#FB7185'
                        : entry.amountMinor >= 0
                          ? '#38BDF8'
                          : '#EF4444';
                  return <Cell key={`${entry.label}-${idx}`} fill={fill} />;
                })}
              </Bar>
            </BarChart>
          ) : (
            <LineChart data={[...netSavingsSeries]} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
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
              <ReferenceLine y={0} stroke="rgba(148,163,184,0.35)" strokeDasharray="3 3" />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--color-surface)',
                  borderColor: 'var(--color-line)',
                  borderRadius: '12px',
                  fontSize: '12px',
                }}
                formatter={(value: unknown) => [
                  formatMoney(Number(value ?? 0), { currency, showSign: true }),
                  'Net Savings',
                ]}
              />
              <Line
                type="monotone"
                dataKey="netSavingsMinor"
                stroke="#38BDF8"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#38BDF8' }}
                activeDot={{ r: 5 }}
                isAnimationActive
                animationDuration={650}
              />
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
