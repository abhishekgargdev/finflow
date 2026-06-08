'use client';

import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartCard } from '@/components/common/chart-card';
import { EmptyState } from '@/components/common/empty-state';
import type { CurrencyCode } from '@/constants/currencies';
import { formatMoney } from '@/lib/money';
import type { AllocationSliceDTO } from '@/modules/investments/schema';

interface AllocationChartsProps {
  byAssetType: AllocationSliceDTO[];
  byHolding: AllocationSliceDTO[];
  currency: CurrencyCode;
}

export function AllocationCharts({ byAssetType, byHolding, currency }: AllocationChartsProps) {
  if (byAssetType.length === 0) {
    return (
      <EmptyState
        illustration="insightsChart"
        illustrationTone="info"
        title="No portfolio allocation yet"
        description="Add holdings to visualize diversification across asset classes and positions."
      />
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-5">
        <ChartCard
          title="Allocation by Asset Class"
          description="Current value share across asset types"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={byAssetType}
                    dataKey="valueMinor"
                    nameKey="label"
                    innerRadius={56}
                    outerRadius={84}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {byAssetType.map((slice) => (
                      <Cell key={slice.key} fill={slice.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val) =>
                      formatMoney(typeof val === 'number' ? val : 0, { currency })
                    }
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-line)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2.5">
              {byAssetType.map((slice) => (
                <div key={slice.key} className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: slice.color }}
                      aria-hidden="true"
                    />
                    <span className="text-fg truncate">{slice.label}</span>
                  </div>
                  <span className="font-mono tabular-nums text-fg-muted shrink-0">
                    {slice.sharePercent.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </ChartCard>
      </div>

      <div className="lg:col-span-7">
        <ChartCard title="Allocation by Holding" description="Top positions by current market value">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={byHolding.slice(0, 8)}
                layout="vertical"
                margin={{ top: 4, right: 20, bottom: 4, left: 8 }}
              >
                <XAxis
                  type="number"
                  tickFormatter={(v) => formatMoney(Number(v), { currency, compact: true })}
                  tick={{ fontSize: 11, fill: 'var(--fg-muted)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={130}
                  tick={{ fontSize: 11, fill: 'var(--fg-muted)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(val) =>
                    formatMoney(typeof val === 'number' ? val : 0, { currency })
                  }
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-line)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="valueMinor" radius={[0, 6, 6, 0]}>
                  {byHolding.slice(0, 8).map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>
    </div>
  );
}
