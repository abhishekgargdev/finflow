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

function formatHoldingTickLabel(rawLabel: string, maxLength = 20): string {
  const cleaned = rawLabel.includes(' · ') ? rawLabel.split(' · ').slice(1).join(' · ') : rawLabel;
  const trimmed = cleaned.trim() || rawLabel.trim();
  if (trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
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

  const topHoldings = byHolding.slice(0, 8);
  const holdingsChartHeight = Math.max(256, topHoldings.length * 40 + 36);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="lg:col-span-5">
        <ChartCard
          title="Allocation by Asset Class"
          description="Current value share across asset types"
        >
          <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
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
                      color: 'var(--fg)',
                    }}
                    itemStyle={{ color: 'var(--fg)' }}
                    labelStyle={{ color: 'var(--fg)', fontWeight: 600 }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2.5">
              {byAssetType.map((slice) => (
                <div key={slice.key} className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{ backgroundColor: slice.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate text-fg">{slice.label}</span>
                  </div>
                  <span className="shrink-0 font-mono text-fg-muted tabular-nums">
                    {slice.sharePercent.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </ChartCard>
      </div>

      <div className="lg:col-span-7">
        <ChartCard
          title="Allocation by Holding"
          description="Top positions by current market value"
        >
          <div style={{ height: `${holdingsChartHeight}px` }} className="w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topHoldings}
                layout="vertical"
                margin={{ top: 6, right: 20, bottom: 6, left: 4 }}
                barCategoryGap="24%"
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
                  width={156}
                  interval={0}
                  tickFormatter={(value: string) => formatHoldingTickLabel(value, 20)}
                  tick={{ fontSize: 11, fill: 'var(--fg-muted)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'var(--bg-surface-subtle)', opacity: 0.6 }}
                  formatter={(val, _name, item) => {
                    const share =
                      item && typeof item.payload?.sharePercent === 'number'
                        ? ` (${item.payload.sharePercent.toFixed(1)}%)`
                        : '';
                    return `${formatMoney(typeof val === 'number' ? val : 0, { currency })}${share}`;
                  }}
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-line)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: 'var(--fg)',
                  }}
                  itemStyle={{ color: 'var(--fg)' }}
                  labelStyle={{ color: 'var(--fg)', fontWeight: 600, marginBottom: '2px' }}
                />
                <Bar dataKey="valueMinor" barSize={18} radius={[0, 6, 6, 0]}>
                  {topHoldings.map((entry) => (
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
