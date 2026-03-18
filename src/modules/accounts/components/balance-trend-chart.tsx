'use client';

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CurrencyCode } from '@/constants/currencies';
import { formatMoney, fromMinor } from '@/lib/money';
import type { BalanceTrendPoint } from '@/modules/accounts/schema';

export interface BalanceTrendChartProps {
  data: readonly BalanceTrendPoint[];
  currency: CurrencyCode;
  mode: 'balance' | 'flow';
}

export function BalanceTrendChart({ data, currency, mode }: BalanceTrendChartProps) {
  const chartData = data.map((point) => ({
    label: point.label,
    monthKey: point.monthKey,
    balance: fromMinor(point.balanceMinor, currency),
    inflow: fromMinor(point.inflowMinor, currency),
    outflow: fromMinor(point.outflowMinor, currency),
    balanceMinor: point.balanceMinor,
    inflowMinor: point.inflowMinor,
    outflowMinor: point.outflowMinor,
  }));

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="acctBalanceFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--ff-accent)" stopOpacity={0.32} />
            <stop offset="95%" stopColor="var(--ff-accent)" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="acctInflowFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--ff-gain)" stopOpacity={0.3} />
            <stop offset="95%" stopColor="var(--ff-gain)" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="acctOutflowFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--ff-loss)" stopOpacity={0.25} />
            <stop offset="95%" stopColor="var(--ff-loss)" stopOpacity={0} />
          </linearGradient>
        </defs>

        <CartesianGrid stroke="var(--ff-border)" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="label"
          axisLine={false}
          tickLine={false}
          tick={{ fill: 'var(--ff-fg-muted)', fontSize: 12 }}
          dy={8}
        />
        <YAxis
          axisLine={false}
          tickLine={false}
          width={68}
          tick={{ fill: 'var(--ff-fg-muted)', fontSize: 12 }}
          tickFormatter={(value: number) =>
            formatMoney(Math.round(value * 100), { currency, compact: true })
          }
        />
        <Tooltip
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const row = payload[0]?.payload as (typeof chartData)[number];
            return (
              <div className="glass-elevated rounded-xl px-3.5 py-2.5 text-xs shadow-float space-y-1">
                <p className="font-semibold text-fg">{row.monthKey}</p>
                {mode === 'balance' ? (
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-fg-muted">Closing Balance</span>
                    <span className="font-semibold text-accent tabular-nums">
                      {formatMoney(row.balanceMinor, { currency })}
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-fg-muted">Monthly In</span>
                      <span className="font-medium text-gain tabular-nums">
                        {formatMoney(row.inflowMinor, { currency })}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-fg-muted">Monthly Out</span>
                      <span className="font-medium text-loss tabular-nums">
                        {formatMoney(row.outflowMinor, { currency })}
                      </span>
                    </div>
                  </>
                )}
              </div>
            );
          }}
        />

        {mode === 'balance' ? (
          <Area
            type="monotone"
            dataKey="balance"
            stroke="var(--ff-accent)"
            strokeWidth={2.2}
            fill="url(#acctBalanceFill)"
            animationDuration={550}
          />
        ) : (
          <>
            <Area
              type="monotone"
              dataKey="inflow"
              stroke="var(--ff-gain)"
              strokeWidth={2}
              fill="url(#acctInflowFill)"
              animationDuration={550}
            />
            <Area
              type="monotone"
              dataKey="outflow"
              stroke="var(--ff-loss)"
              strokeWidth={2}
              fill="url(#acctOutflowFill)"
              animationDuration={550}
            />
          </>
        )}
      </AreaChart>
    </ResponsiveContainer>
  );
}
