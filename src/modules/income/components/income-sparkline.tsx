'use client';

import { Area, AreaChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { CurrencyCode } from '@/constants/currencies';
import { formatMoney, fromMinor } from '@/lib/money';
import type { IncomeSparklinePoint } from '@/modules/income/schema';

export interface IncomeSparklineProps {
  data: readonly IncomeSparklinePoint[];
  currency: CurrencyCode;
}

export function IncomeSparkline({ data, currency }: IncomeSparklineProps) {
  const chartData = data.map((point) => ({
    label: point.label,
    totalMajor: fromMinor(point.totalMinor, currency),
    totalMinor: point.totalMinor,
    count: point.count,
  }));

  return (
    <div className="h-16 w-full" aria-label="6-month income trend sparkline">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 4, right: 2, left: 2, bottom: 2 }}>
          <defs>
            <linearGradient id="incomeSparklineFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--color-gain)" stopOpacity={0.35} />
              <stop offset="95%" stopColor="var(--color-gain)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <Tooltip
            cursor={{ stroke: 'var(--color-line-strong)', strokeDasharray: '3 3' }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const entry = payload[0]?.payload as
                | { label: string; totalMinor: number; count: number }
                | undefined;
              if (!entry) return null;
              return (
                <div className="rounded-xl glass-elevated px-2.5 py-1.5 text-xs shadow-float">
                  <p className="font-medium text-fg">{entry.label}</p>
                  <p className="text-gain font-semibold tabular-nums">
                    {formatMoney(entry.totalMinor, { currency })}
                  </p>
                  <p className="text-[11px] text-fg-muted">
                    {entry.count} {entry.count === 1 ? 'entry' : 'entries'}
                  </p>
                </div>
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="totalMajor"
            stroke="var(--color-gain)"
            strokeWidth={2}
            fill="url(#incomeSparklineFill)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
