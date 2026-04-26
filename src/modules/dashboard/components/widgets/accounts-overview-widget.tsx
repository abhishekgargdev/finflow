'use client';

import Link from 'next/link';
import { Wallet } from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AmountText } from '@/components/common/amount-text';
import { EmptyState } from '@/components/common/empty-state';
import type { CurrencyCode } from '@/constants/currencies';
import { ROUTES } from '@/constants/routes';
import { formatMoney } from '@/lib/money';
import type {
  DashboardAccountCardDTO,
  NetWorthTrendPointDTO,
} from '@/modules/dashboard/schema';

export interface AccountsOverviewWidgetProps {
  accounts: readonly DashboardAccountCardDTO[];
  netWorthTrend: readonly NetWorthTrendPointDTO[];
  currency: CurrencyCode;
}

export function AccountsOverviewWidget({
  accounts,
  netWorthTrend,
  currency,
}: AccountsOverviewWidgetProps) {
  if (accounts.length === 0) {
    return (
      <EmptyState
        illustration="wallet"
        illustrationTone="info"
        title="No active accounts"
        description="Add bank accounts, cash, wallets, or credit cards to see live balances and net worth trend."
        className="py-8"
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Horizontal Snap Account Carousel */}
      <div className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory">
        {accounts.map((acc) => (
          <Link
            key={acc.id}
            href={`${ROUTES.ACCOUNTS}/${acc.id}`}
            className="snap-start shrink-0 w-52 rounded-xl border border-line bg-surface-subtle/50 hover:border-accent/50 p-3.5 transition-colors flex flex-col justify-between gap-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-fg truncate">{acc.name}</span>
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: acc.color }}
                aria-hidden="true"
              />
            </div>

            <AmountText
              amountMinor={acc.currentBalance}
              currency={acc.currency}
              kind="neutral"
              className="text-base font-semibold"
            />

            <div className="text-[11px] text-fg-muted flex items-center justify-between gap-2 tabular-nums">
              <span className="truncate">
                {acc.bankName ?? acc.type.replace('_', ' ')}
                {acc.maskedLast4 ? ` · ${acc.maskedLast4}` : ''}
              </span>
              {acc.utilizationPercent !== null ? (
                <span className="shrink-0 text-warning">{acc.utilizationPercent.toFixed(0)}%</span>
              ) : null}
            </div>
          </Link>
        ))}
      </div>

      {/* 6-Month Net Worth Trend */}
      <div className="space-y-1.5">
        <p className="text-xs text-fg-muted">6-month net worth trend</p>
        <div className="h-36 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={[...netWorthTrend]} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="dashNetWorthGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.02} />
                </linearGradient>
              </defs>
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
                width={60}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--color-surface)',
                  borderColor: 'var(--color-line)',
                  borderRadius: '12px',
                  fontSize: '12px',
                }}
                formatter={(value: unknown) => [
                  formatMoney(Number(value ?? 0), { currency }),
                  'Net Worth',
                ]}
              />
              <Area
                type="monotone"
                dataKey="netWorthMinor"
                stroke="#38BDF8"
                strokeWidth={2}
                fill="url(#dashNetWorthGrad)"
                isAnimationActive
                animationDuration={650}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
