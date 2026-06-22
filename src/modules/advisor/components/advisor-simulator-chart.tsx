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
import type { SimulatorScenario } from '@/constants/advisor';
import { CURRENCIES, type CurrencyCode } from '@/constants/currencies';
import type { WhatIfSeriesPoint } from '../schema';

export interface AdvisorSimulatorChartProps {
  series: WhatIfSeriesPoint[];
  scenario: SimulatorScenario;
  currency: CurrencyCode;
}

export function AdvisorSimulatorChart({
  series,
  scenario,
  currency,
}: AdvisorSimulatorChartProps) {
  const cfg = CURRENCIES[currency] ?? CURRENCIES.INR;
  const factor = cfg.minorUnitFactor;

  const chartData = series.map((pt) => ({
    label: pt.label,
    projected: Math.round(pt.projectedMinor / factor),
    baseline: Math.round(pt.baselineMinor / factor),
  }));

  const primaryLabel =
    scenario === 'loan_prepay'
      ? 'Balance With Prepayment'
      : scenario === 'emergency_runway'
        ? 'Liquid Reserve'
        : 'Projected Corpus';
  const secondaryLabel =
    scenario === 'loan_prepay'
      ? 'Baseline Loan Balance'
      : scenario === 'emergency_runway'
        ? '6-Month Target'
        : 'Total Contributed';

  return (
    <div className="h-[280px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
          <defs>
            <linearGradient id="simProjectedGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--color-accent)" stopOpacity={0.35} />
              <stop offset="95%" stopColor="var(--color-accent)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" opacity={0.45} />
          <XAxis dataKey="label" tick={{ fill: 'var(--color-fg-muted)', fontSize: 11 }} />
          <YAxis
            tick={{ fill: 'var(--color-fg-muted)', fontSize: 11 }}
            tickFormatter={(val: number) =>
              val >= 100_000 ? `${cfg.symbol}${(val / 100_000).toFixed(1)}L` : `${cfg.symbol}${val}`
            }
          />
          <Tooltip
            contentStyle={{
              backgroundColor: 'var(--color-surface)',
              borderColor: 'var(--color-line)',
              borderRadius: '12px',
              fontSize: '12px',
            }}
            formatter={(value: unknown) =>
              `${cfg.symbol}${Number(value ?? 0).toLocaleString(cfg.locale)}`
            }
          />
          <Area
            type="monotone"
            dataKey="baseline"
            name={secondaryLabel}
            stroke="var(--color-fg-muted)"
            strokeDasharray="4 4"
            fill="transparent"
            strokeWidth={2}
          />
          <Area
            type="monotone"
            dataKey="projected"
            name={primaryLabel}
            stroke="var(--color-accent)"
            fill="url(#simProjectedGrad)"
            strokeWidth={2.5}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
