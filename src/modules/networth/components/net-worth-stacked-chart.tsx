'use client';

import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartCard } from '@/components/common/chart-card';
import type { CurrencyCode } from '@/constants/currencies';
import {
  NET_WORTH_ALLOCATION_COLORS,
  NET_WORTH_HISTORY_RANGES,
  type NetWorthHistoryRange,
} from '@/constants/networth';
import { formatMoney } from '@/lib/money';
import type { NetWorthHistoryDTO } from '@/modules/networth/schema';

interface NetWorthStackedChartProps {
  history: NetWorthHistoryDTO | undefined;
  range: NetWorthHistoryRange;
  onRangeChange: (next: NetWorthHistoryRange) => void;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

const RANGE_LABELS: Record<NetWorthHistoryRange, string> = {
  '6m': '6M',
  '1y': '1Y',
  '2y': '2Y',
  all: 'All',
};

interface ChartRow {
  label: string;
  monthKey: string;
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  accounts: number;
  investments: number;
  assets: number;
}

function CustomTooltip({
  active,
  payload,
  label,
  currency,
}: {
  active?: boolean;
  payload?: Array<{ payload: ChartRow }>;
  label?: string;
  currency: CurrencyCode;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-xl border border-line-strong bg-surface-elevated/95 backdrop-blur-md px-3.5 py-2.5 shadow-float text-xs space-y-1.5 min-w-[200px]">
      <p className="font-semibold text-fg">{label}</p>
      <div className="flex items-center justify-between gap-4">
        <span className="text-fg-muted">Net Worth</span>
        <span className="font-semibold tabular-nums text-fg">
          {formatMoney(row.netWorth, { currency })}
        </span>
      </div>
      <div className="h-px bg-line" />
      <div className="flex items-center justify-between gap-4">
        <span className="text-gain">Total Assets</span>
        <span className="tabular-nums text-fg">{formatMoney(row.totalAssets, { currency })}</span>
      </div>
      <div className="flex items-center justify-between gap-4 text-[11px] text-fg-muted pl-2">
        <span>Accounts / Inv / Physical</span>
        <span className="tabular-nums">
          {formatMoney(row.accounts, { currency, compact: true })} /{' '}
          {formatMoney(row.investments, { currency, compact: true })} /{' '}
          {formatMoney(row.assets, { currency, compact: true })}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-loss">Total Liabilities</span>
        <span className="tabular-nums text-fg">
          {formatMoney(row.totalLiabilities, { currency })}
        </span>
      </div>
    </div>
  );
}

export function NetWorthStackedChart({
  history,
  range,
  onRangeChange,
  loading,
  error,
  onRetry,
}: NetWorthStackedChartProps) {
  const currency: CurrencyCode = history?.currency ?? 'INR';
  const rows: ChartRow[] = (history?.points ?? []).map((pt) => ({
    label: pt.label,
    monthKey: pt.monthKey,
    totalAssets: pt.totalAssetsMinor,
    totalLiabilities: pt.totalLiabilitiesMinor,
    netWorth: pt.netWorthMinor,
    accounts: pt.accountsMinor,
    investments: pt.investmentsMinor,
    assets: pt.assetsMinor,
  }));

  const rangeSwitcher = (
    <div
      role="group"
      aria-label="Net worth history range"
      className="inline-flex items-center rounded-lg border border-line bg-surface-subtle p-0.5"
    >
      {NET_WORTH_HISTORY_RANGES.map((item) => (
        <button
          key={item}
          type="button"
          onClick={() => onRangeChange(item)}
          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            range === item
              ? 'bg-accent text-white'
              : 'text-fg-muted hover:text-fg'
          }`}
        >
          {RANGE_LABELS[item]}
        </button>
      ))}
    </div>
  );

  return (
    <ChartCard
      title="Assets vs Liabilities Trend"
      description="Monthly snapshots tracking total assets, debt obligations, and net worth."
      action={rangeSwitcher}
      loading={loading}
      error={error}
      onRetry={onRetry}
      isEmpty={rows.length === 0}
      emptyMessage="Add accounts, assets, or liabilities and record a monthly snapshot to build your trajectory."
      heightClass="h-72"
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="nwAssetsFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={NET_WORTH_ALLOCATION_COLORS.investments} stopOpacity={0.35} />
              <stop offset="95%" stopColor={NET_WORTH_ALLOCATION_COLORS.investments} stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="nwLiabilitiesFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={NET_WORTH_ALLOCATION_COLORS.liabilities} stopOpacity={0.3} />
              <stop offset="95%" stopColor={NET_WORTH_ALLOCATION_COLORS.liabilities} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.14)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: 'var(--color-fg-muted)' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tickFormatter={(v: number) => formatMoney(v, { currency, compact: true })}
            tick={{ fontSize: 11, fill: 'var(--color-fg-muted)' }}
            axisLine={false}
            tickLine={false}
            width={68}
          />
          <Tooltip content={<CustomTooltip currency={currency} />} />
          <Area
            type="monotone"
            dataKey="totalAssets"
            name="Total Assets"
            stackId="balance"
            stroke={NET_WORTH_ALLOCATION_COLORS.investments}
            strokeWidth={2}
            fill="url(#nwAssetsFill)"
          />
          <Area
            type="monotone"
            dataKey="totalLiabilities"
            name="Total Liabilities"
            stackId="debt"
            stroke={NET_WORTH_ALLOCATION_COLORS.liabilities}
            strokeWidth={2}
            fill="url(#nwLiabilitiesFill)"
          />
          <Line
            type="monotone"
            dataKey="netWorth"
            name="Net Worth"
            stroke={NET_WORTH_ALLOCATION_COLORS.accounts}
            strokeWidth={2.5}
            dot={{ r: 3, strokeWidth: 0, fill: NET_WORTH_ALLOCATION_COLORS.accounts }}
            activeDot={{ r: 5 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
