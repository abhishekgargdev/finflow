'use client';

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { ChartCard } from '@/components/common/chart-card';
import type { CurrencyCode } from '@/constants/currencies';
import { formatMoney } from '@/lib/money';
import type { NetWorthAllocationSliceDTO } from '@/modules/networth/schema';

interface NetWorthAllocationDonutProps {
  slices: NetWorthAllocationSliceDTO[];
  totalAssetsMinor: number;
  currency: CurrencyCode;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

function AllocationTooltip({
  active,
  payload,
  currency,
}: {
  active?: boolean;
  payload?: Array<{ payload: NetWorthAllocationSliceDTO }>;
  currency: CurrencyCode;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const slice = payload[0]?.payload;
  if (!slice) return null;

  return (
    <div className="rounded-xl border border-line-strong bg-surface-elevated/95 backdrop-blur-md px-3 py-2 shadow-float text-xs">
      <p className="font-semibold text-fg">{slice.label}</p>
      <p className="tabular-nums text-fg-muted mt-0.5">
        {formatMoney(slice.valueMinor, { currency })} ({slice.sharePercent}%)
      </p>
    </div>
  );
}

export function NetWorthAllocationDonut({
  slices,
  totalAssetsMinor,
  currency,
  loading,
  error,
  onRetry,
}: NetWorthAllocationDonutProps) {
  return (
    <ChartCard
      title="Asset Allocation"
      description="Distribution across liquid accounts, market investments, and physical assets."
      loading={loading}
      error={error}
      onRetry={onRetry}
      isEmpty={slices.length === 0 || totalAssetsMinor <= 0}
      emptyMessage="Add accounts, investments, or non-market assets to visualize your asset mix."
      heightClass="h-auto"
    >
      <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] items-center gap-5">
        <div className="relative h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={slices}
                dataKey="valueMinor"
                nameKey="label"
                innerRadius={56}
                outerRadius={80}
                paddingAngle={2}
                strokeWidth={0}
              >
                {slices.map((slice) => (
                  <Cell key={slice.key} fill={slice.color} />
                ))}
              </Pie>
              <Tooltip content={<AllocationTooltip currency={currency} />} />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-2">
            <span className="text-[11px] text-fg-muted">Gross Assets</span>
            <span className="text-sm font-semibold tabular-nums text-fg mt-0.5">
              {formatMoney(totalAssetsMinor, { currency, compact: true })}
            </span>
          </div>
        </div>

        <ul className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
          {slices.map((slice) => (
            <li key={slice.key} className="flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: slice.color }}
                  aria-hidden="true"
                />
                <span className="text-fg truncate">{slice.label}</span>
              </div>
              <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                <span className="font-medium text-fg">
                  {formatMoney(slice.valueMinor, { currency, compact: true })}
                </span>
                <span className="text-fg-muted w-11 text-right">{slice.sharePercent}%</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </ChartCard>
  );
}
