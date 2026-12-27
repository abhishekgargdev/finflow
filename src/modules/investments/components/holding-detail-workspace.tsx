'use client';

import {
  ArrowLeft,
  Clock,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AmountText } from '@/components/common/amount-text';
import { ChartCard } from '@/components/common/chart-card';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { InvestmentAssetGlyph } from '@/components/illustrations';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ASSET_TYPE_LABELS,
  INVESTMENT_DISCLAIMER,
  PRICE_CHART_RANGES,
  type PriceChartRange,
} from '@/constants/investments';
import { ROUTES } from '@/constants/routes';
import { formatMoney } from '@/lib/money';
import { useAccountsQuery } from '@/modules/accounts/hooks';
import { HoldingAiDrawer } from '@/modules/investments/components/holding-ai-drawer';
import {
  HoldingFormModal,
  type AccountOption,
} from '@/modules/investments/components/holding-form-modal';
import { InvestmentTxModal } from '@/modules/investments/components/investment-tx-modal';
import { MarketNewsPanel } from '@/modules/investments/components/market-news-panel';
import {
  useAnalyzeHoldingMutation,
  useDeleteHoldingMutation,
  useDeleteInvestmentTxMutation,
  useHoldingDetailQuery,
} from '@/modules/investments/hooks';
import type { HoldingAiAnalysisDTO } from '@/modules/investments/schema';

interface HoldingDetailWorkspaceProps {
  holdingId: string;
}

export function HoldingDetailWorkspace({ holdingId }: HoldingDetailWorkspaceProps) {
  const router = useRouter();
  const [range, setRange] = useState<PriceChartRange>('1M');
  const { data, isLoading, isError, error, refetch } = useHoldingDetailQuery(holdingId, range);
  const { data: accountsData } = useAccountsQuery({ includeArchived: false });

  const deleteHoldingMutation = useDeleteHoldingMutation();
  const deleteTxMutation = useDeleteInvestmentTxMutation();
  const analyzeMutation = useAnalyzeHoldingMutation();

  const [editOpen, setEditOpen] = useState(false);
  const [txOpen, setTxOpen] = useState(false);
  const [deleteHoldingOpen, setDeleteHoldingOpen] = useState(false);
  const [deleteTxId, setDeleteTxId] = useState<string | null>(null);

  const [aiOpen, setAiOpen] = useState(false);
  const [aiResult, setAiResult] = useState<HoldingAiAnalysisDTO | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const accountOptions: AccountOption[] = useMemo(
    () =>
      (accountsData?.accounts ?? []).map((a) => ({
        id: a.id,
        name: a.name,
        currency: a.currency,
      })),
    [accountsData],
  );

  async function triggerAiExplain() {
    setAiOpen(true);
    setAiResult(null);
    setAiError(null);
    try {
      const res = await analyzeMutation.mutateAsync(holdingId);
      setAiResult(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to run AI analysis');
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-12 w-72 max-w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
        <Skeleton className="h-48 w-full rounded-2xl" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <ErrorState
        message={error?.message ?? 'Holding could not be loaded'}
        onRetry={() => void refetch()}
      />
    );
  }

  const { holding, transactions, priceHistory } = data;
  const isDayUp = holding.dayChangePercent >= 0;
  const isPnlUp = holding.unrealizedPnlMinor >= 0;
  const chartColor = isPnlUp ? '#10b981' : '#f43f5e';

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Header */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div className="space-y-1">
          <Link
            href={ROUTES.INVESTMENTS}
            className="inline-flex items-center gap-1.5 text-xs text-fg-muted transition-colors hover:text-fg"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Investments</span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <InvestmentAssetGlyph assetType={holding.assetType} className="h-5 w-5" />
            </span>
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h1 className="text-2xl font-semibold text-fg">{holding.symbol}</h1>
              <span className="text-sm text-fg-muted">
                {holding.name} · {ASSET_TYPE_LABELS[holding.assetType]}
                {holding.exchange ? ` · ${holding.exchange}` : ''}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-mono text-sm tabular-nums">
            <span className="text-xl font-semibold text-fg">
              {formatMoney(holding.currentPriceMinor, { currency: holding.currency })}
            </span>
            <span
              className={`inline-flex items-center gap-1 text-xs font-medium ${
                isDayUp ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {isDayUp ? (
                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isDayUp ? '+' : ''}
              {holding.dayChangePercent.toFixed(2)}% today
            </span>
            {holding.isStalePrice ? (
              <span className="inline-flex items-center gap-1 font-sans text-xs text-amber-400">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{holding.staleReason ?? 'Stale cached quote'}</span>
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => setTxOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Record Transaction</span>
          </Button>
          <Button size="sm" variant="secondary" onClick={() => void triggerAiExplain()}>
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Explain This Move</span>
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEditOpen(true)}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Edit</span>
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label="Delete holding"
            onClick={() => setDeleteHoldingOpen(true)}
          >
            <Trash2 className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Key Position Metrics Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        <Card className="p-3.5">
          <div className="text-[11px] text-fg-muted">Quantity</div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-fg tabular-nums">
            {holding.quantity.toLocaleString()}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-fg-muted">Avg Cost</div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-fg tabular-nums">
            {formatMoney(holding.avgBuyPriceMinor, { currency: holding.currency })}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-fg-muted">Current Value</div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-fg tabular-nums">
            {formatMoney(holding.currentValueMinor, { currency: holding.currency })}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-fg-muted">Unrealized P&L</div>
          <div className="mt-0.5 font-mono tabular-nums">
            <AmountText
              minorUnits={holding.unrealizedPnlMinor}
              currency={holding.currency}
              showSign
              className="text-sm font-semibold"
            />
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-fg-muted">Realized P&L</div>
          <div className="mt-0.5 font-mono tabular-nums">
            <AmountText
              minorUnits={holding.realizedPnlMinor}
              currency={holding.currency}
              showSign
              className="text-sm font-semibold"
            />
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-fg-muted">XIRR</div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-fg tabular-nums">
            {holding.xirrPercent !== null
              ? `${holding.xirrPercent >= 0 ? '+' : ''}${holding.xirrPercent.toFixed(2)}%`
              : '—'}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] text-fg-muted">Charges · Div/Int</div>
          <div className="mt-0.5 font-mono text-xs text-fg tabular-nums">
            {formatMoney(holding.totalFeesMinor, { currency: holding.currency })} ·{' '}
            {formatMoney(holding.totalDividendInterestMinor, { currency: holding.currency })}
          </div>
        </Card>
      </div>

      {/* Price Chart with 1D / 1W / 1M / 1Y / ALL Switcher */}
      <ChartCard
        title="Price Trend"
        description={`Provider: ${holding.priceProvider}`}
        action={
          <div className="bg-surface-muted/40 inline-flex items-center gap-1 rounded-lg border border-line p-0.5">
            {PRICE_CHART_RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-md px-2.5 py-1 font-mono text-xs font-medium transition-colors ${
                  range === r ? 'bg-accent text-white' : 'text-fg-muted hover:text-fg'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        }
      >
        {priceHistory.length > 1 ? (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={priceHistory} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="invPriceGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={chartColor} stopOpacity={0.32} />
                    <stop offset="95%" stopColor={chartColor} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-line)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: 'var(--fg-muted)' }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis
                  domain={['auto', 'auto']}
                  tickFormatter={(v) =>
                    formatMoney(Number(v), { currency: holding.currency, compact: true })
                  }
                  tick={{ fontSize: 11, fill: 'var(--fg-muted)' }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                />
                <Tooltip
                  formatter={(val) =>
                    formatMoney(typeof val === 'number' ? val : 0, { currency: holding.currency })
                  }
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-line)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="priceMinor"
                  stroke={chartColor}
                  strokeWidth={2}
                  fill="url(#invPriceGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-44 items-center justify-center text-xs text-fg-muted">
            Historical chart points will populate as market snapshots are fetched.
          </div>
        )}
      </ChartCard>

      {/* Buy / Sell / SIP / Dividend History */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-fg">
            Transaction History ({transactions.length})
          </h2>
          <Button size="sm" variant="secondary" onClick={() => setTxOpen(true)}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Entry</span>
          </Button>
        </div>

        {transactions.length === 0 ? (
          <div className="p-6">
            <EmptyState
              illustration="investmentGrowth"
              illustrationTone="gain"
              title="No transactions logged"
              description="Record buys, sells, SIP installments, dividends, or interest credits to track XIRR and realized gains."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-fg-muted">
                  <th className="px-4 py-2.5 font-medium">Date</th>
                  <th className="px-3 py-2.5 font-medium">Type</th>
                  <th className="px-3 py-2.5 text-right font-medium">Qty</th>
                  <th className="px-3 py-2.5 text-right font-medium">Price / Payout</th>
                  <th className="px-3 py-2.5 text-right font-medium">Fees</th>
                  <th className="px-3 py-2.5 text-right font-medium">Total</th>
                  <th className="px-4 py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-surface-muted/30">
                    <td className="px-4 py-2.5 font-mono text-xs text-fg-muted tabular-nums">
                      {tx.date.slice(0, 10)}
                    </td>
                    <td className="px-3 py-2.5 text-xs font-medium text-fg uppercase">
                      {tx.type}
                      {tx.linkedIncomeId ? (
                        <span className="font-normal text-emerald-400 normal-case">
                          {' '}
                          · Synced to Income
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-xs text-fg tabular-nums">
                      {tx.quantity > 0 ? tx.quantity.toLocaleString() : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-xs text-fg tabular-nums">
                      {formatMoney(tx.priceMinor, { currency: holding.currency })}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-xs text-fg-muted tabular-nums">
                      {formatMoney(tx.feesMinor, { currency: holding.currency })}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-xs font-medium text-fg tabular-nums">
                      {formatMoney(tx.totalMinor, { currency: holding.currency })}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Delete transaction"
                        onClick={() => setDeleteTxId(tx.id)}
                      >
                        <Trash2
                          className="h-3.5 w-3.5 text-fg-muted hover:text-rose-400"
                          aria-hidden="true"
                        />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Symbol-Specific Market News */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-fg">Recent Headlines for {holding.symbol}</h2>
        <MarketNewsPanel symbol={holding.symbol} limit={6} />
      </div>

      <p className="text-xs text-fg-muted">{INVESTMENT_DISCLAIMER}</p>

      {/* Modals & Drawers */}
      {editOpen ? (
        <HoldingFormModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          accounts={accountOptions}
          holding={holding}
        />
      ) : null}

      {txOpen ? (
        <InvestmentTxModal
          open={txOpen}
          onClose={() => setTxOpen(false)}
          holding={holding}
          accounts={accountOptions}
        />
      ) : null}

      <HoldingAiDrawer
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        holding={holding}
        analysis={aiResult}
        loading={analyzeMutation.isPending}
        error={aiError}
        onRetry={() => void triggerAiExplain()}
      />

      <ConfirmDialog
        open={deleteHoldingOpen}
        onClose={() => setDeleteHoldingOpen(false)}
        title={`Remove ${holding.symbol}?`}
        description="This soft-deletes the holding from your portfolio summary. Linked Income entries remain untouched."
        confirmLabel="Remove Holding"
        variant="danger"
        loading={deleteHoldingMutation.isPending}
        onConfirm={async () => {
          await deleteHoldingMutation.mutateAsync(holding.id);
          router.push(ROUTES.INVESTMENTS);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTxId)}
        onClose={() => setDeleteTxId(null)}
        title="Delete Transaction?"
        description="Removing this entry recalculates your average buy cost, quantity, and realized P&L."
        confirmLabel="Delete"
        variant="danger"
        loading={deleteTxMutation.isPending}
        onConfirm={async () => {
          if (deleteTxId) {
            await deleteTxMutation.mutateAsync(deleteTxId);
            setDeleteTxId(null);
          }
        }}
      />
    </div>
  );
}
