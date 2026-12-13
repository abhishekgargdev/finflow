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
import type { SampleCashflowPoint } from '@/data/samples/foundation-sample';
import { formatMoney, fromMinor } from '@/lib/money';

export interface CashflowChartProps {
  data: readonly SampleCashflowPoint[];
  currency: CurrencyCode;
  mode: 'flow' | 'net';
}

export function CashflowChart({ data, currency, mode }: CashflowChartProps) {
  const chartData = data.map((point) => ({
    month: point.month,
    inflow: fromMinor(point.inflowMinor, currency),
    outflow: fromMinor(point.outflowMinor, currency),
    net: fromMinor(point.inflowMinor - point.outflowMinor, currency),
    inflowMinor: point.inflowMinor,
    outflowMinor: point.outflowMinor,
    netMinor: point.inflowMinor - point.outflowMinor,
  }));

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="finflowGainFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--ff-gain)" stopOpacity={0.32} />
            <stop offset="95%" stopColor="var(--ff-gain)" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="finflowLossFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--ff-loss)" stopOpacity={0.26} />
            <stop offset="95%" stopColor="var(--ff-loss)" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="finflowAccentFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--ff-accent)" stopOpacity={0.32} />
            <stop offset="95%" stopColor="var(--ff-accent)" stopOpacity={0} />
          </linearGradient>
        </defs>

        <CartesianGrid stroke="var(--ff-border)" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="month"
          axisLine={false}
          tickLine={false}
          tick={{ fill: 'var(--ff-fg-muted)', fontSize: 12 }}
          dy={8}
        />
        <YAxis
          axisLine={false}
          tickLine={false}
          width={64}
          tick={{ fill: 'var(--ff-fg-muted)', fontSize: 12 }}
          tickFormatter={(value: number) =>
            formatMoney(Math.round(value * 100), { currency, compact: true })
          }
        />
        <Tooltip
          content={({ active, payload, label }) => {
            if (!active || !payload?.length) return null;
            const row = payload[0]?.payload as (typeof chartData)[number];
            return (
              <div className="glass-elevated rounded-xl px-3.5 py-2.5 text-xs shadow-float space-y-1">
                <p className="font-semibold text-fg">{label} 2026</p>
                {mode === 'flow' ? (
                  <>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-fg-muted">Inflow</span>
                      <span className="font-medium text-gain tabular-nums">
                        {formatMoney(row.inflowMinor, { currency })}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-fg-muted">Outflow</span>
                      <span className="font-medium text-loss tabular-nums">
                        {formatMoney(row.outflowMinor, { currency })}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-fg-muted">Net Saved</span>
                    <span className="font-medium text-accent tabular-nums">
                      {formatMoney(row.netMinor, { currency })}
                    </span>
                  </div>
                )}
              </div>
            );
          }}
        />

        {mode === 'flow' ? (
          <>
            <Area
              type="monotone"
              dataKey="inflow"
              stroke="var(--ff-gain)"
              strokeWidth={2}
              fill="url(#finflowGainFill)"
              animationDuration={550}
            />
            <Area
              type="monotone"
              dataKey="outflow"
              stroke="var(--ff-loss)"
              strokeWidth={2}
              fill="url(#finflowLossFill)"
              animationDuration={550}
            />
          </>
        ) : (
          <Area
            type="monotone"
            dataKey="net"
            stroke="var(--ff-accent)"
            strokeWidth={2.2}
            fill="url(#finflowAccentFill)"
            animationDuration={550}
          />
        )}
      </AreaChart>
    </ResponsiveContainer>
  );
}
