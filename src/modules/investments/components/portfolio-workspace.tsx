'use client';

import { useMutation } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpDown,
  ArrowUpRight,
  Bell,
  Briefcase,
  CalendarClock,
  ChevronRight,
  Clock,
  Download,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { InvestmentAssetGlyph } from '@/components/illustrations';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { ChartSkeleton, StatCardSkeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import {
  ASSET_TYPE_LABELS,
  ASSET_TYPES,
  INVESTMENT_DISCLAIMER,
  type AssetType,
  type InvestmentTransactionType,
} from '@/constants/investments';
import { API_ROUTES, ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import { useAccountsQuery } from '@/modules/accounts/hooks';
import type { PortfolioAuditResultDTO } from '@/modules/investments/ai-analyzer';
import {
  calculateFixedReturnValuation,
  daysToMaturity,
  findUpcomingMaturities,
  tenureProgressPercent,
} from '@/modules/investments/calculations';
import { HoldingAiDrawer } from '@/modules/investments/components/holding-ai-drawer';
import {
  HoldingFormModal,
  type AccountOption,
  type HoldingPrefill,
} from '@/modules/investments/components/holding-form-modal';
import { InvestmentTxModal } from '@/modules/investments/components/investment-tx-modal';
import { MarketNewsPanel } from '@/modules/investments/components/market-news-panel';
import { WatchlistPanel } from '@/modules/investments/components/watchlist-panel';
import {
  useAnalyzeHoldingMutation,
  useDismissInvestmentAlertsMutation,
  usePortfolioQuery,
  useRefreshPortfolioMutation,
} from '@/modules/investments/hooks';
import type { HoldingAiAnalysisDTO, HoldingDTO } from '@/modules/investments/schema';

const AllocationCharts = dynamic(
  () =>
    import('@/modules/investments/components/allocation-charts').then(
      (mod) => mod.AllocationCharts,
    ),
  { ssr: false, loading: () => <ChartSkeleton /> },
);

type WorkspaceTab = 'holdings' | 'fixed' | 'allocation' | 'sips' | 'watchlist' | 'news';
type HoldingSortKey = 'value' | 'pnl' | 'pnlPercent' | 'dayChange' | 'xirr' | 'name';
type InstrumentKindFilter = 'all' | 'market' | 'fixed';

const TAB_ITEMS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'holdings', label: 'Holdings' },
  { id: 'fixed', label: 'Fixed-Tenure' },
  { id: 'allocation', label: 'Allocation & Movers' },
  { id: 'sips', label: 'SIP Tracker' },
  { id: 'watchlist', label: 'Watchlist' },
  { id: 'news', label: 'Market News' },
];

const ASSET_FILTER_OPTIONS = [
  { value: 'all', label: 'All Asset Classes' },
  ...ASSET_TYPES.map((t) => ({ value: t, label: ASSET_TYPE_LABELS[t] })),
];

export function PortfolioWorkspace() {
  const { data: portfolio, isLoading, isError, error, refetch } = usePortfolioQuery();
  const { data: accountsData } = useAccountsQuery({ includeArchived: false });
  const refreshMutation = useRefreshPortfolioMutation();
  const dismissAlertsMutation = useDismissInvestmentAlertsMutation();
  const analyzeMutation = useAnalyzeHoldingMutation();

  const [tab, setTab] = useState<WorkspaceTab>('holdings');
  const [search, setSearch] = useState('');
  const [assetFilter, setAssetFilter] = useState<string>('all');
  const [kindFilter, setKindFilter] = useState<InstrumentKindFilter>('all');
  const [sortKey, setSortKey] = useState<HoldingSortKey>('value');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [holdingsPage, setHoldingsPage] = useState(1);
  const [holdingsPageSize, setHoldingsPageSize] = useState(10);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [prefill, setPrefill] = useState<HoldingPrefill | null>(null);
  const [txTarget, setTxTarget] = useState<{
    holding: HoldingDTO;
    type: InvestmentTransactionType;
  } | null>(null);

  const { toast } = useToast();
  const [aiTarget, setAiTarget] = useState<HoldingDTO | null>(null);
  const [aiResult, setAiResult] = useState<HoldingAiAnalysisDTO | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [auditOpen, setAuditOpen] = useState(false);
  const [auditResult, setAuditResult] = useState<PortfolioAuditResultDTO | null>(null);

  const auditMutation = useMutation({
    mutationFn: async () => {
      const res = await http.post<PortfolioAuditResultDTO>(
        API_ROUTES.INVESTMENTS_AI_PORTFOLIO_AUDIT,
      );
      return res.data;
    },
    onSuccess: (data) => {
      setAuditResult(data);
      setAuditOpen(true);
    },
    onError: (err) => {
      toast({
        title: 'Portfolio audit failed',
        description: err instanceof Error ? err.message : 'Unable to run portfolio audit.',
        variant: 'error',
      });
    },
  });

  const upcomingMaturities = useMemo(
    () => findUpcomingMaturities(portfolio?.holdings ?? [], 60),
    [portfolio],
  );

  const fixedTenureHoldings = useMemo(
    () => (portfolio?.holdings ?? []).filter((h) => Boolean(h.fixedReturn)),
    [portfolio],
  );

  const portfolioSplit = useMemo(() => {
    const list = portfolio?.holdings ?? [];
    let marketInvested = 0;
    let marketValue = 0;
    let fixedInvested = 0;
    let fixedValue = 0;
    let fixedProjectedPayout = 0;

    for (const h of list) {
      if (h.fixedReturn) {
        fixedInvested += h.investedMinor;
        fixedValue += h.currentValueMinor;
        const val = calculateFixedReturnValuation({
          assetType: h.assetType,
          principalMinor: h.investedMinor,
          annualRatePercent: h.fixedReturn.annualRatePercent,
          startDate: new Date(h.fixedReturn.startDate),
          maturityDate: h.fixedReturn.maturityDate ? new Date(h.fixedReturn.maturityDate) : null,
          compoundingFrequency: h.fixedReturn.compoundingFrequency,
          monthlyInstallmentMinor: h.fixedReturn.monthlyInstallmentMinor,
        });
        fixedProjectedPayout += val.maturityValueMinor ?? h.currentValueMinor;
      } else {
        marketInvested += h.investedMinor;
        marketValue += h.currentValueMinor;
      }
    }

    const totalValue = Math.max(0, marketValue) + Math.max(0, fixedValue);
    const marketShare = totalValue > 0 ? (Math.max(0, marketValue) / totalValue) * 100 : 0;
    const fixedShare = totalValue > 0 ? (Math.max(0, fixedValue) / totalValue) * 100 : 0;

    return {
      marketCount: list.length - fixedTenureHoldings.length,
      marketInvested,
      marketValue,
      marketPnl: marketValue - marketInvested,
      marketShare,
      fixedCount: fixedTenureHoldings.length,
      fixedInvested,
      fixedValue,
      fixedAccruedGain: fixedValue - fixedInvested,
      fixedProjectedPayout,
      fixedShare,
    };
  }, [portfolio, fixedTenureHoldings.length]);

  const accountOptions: AccountOption[] = useMemo(
    () =>
      (accountsData?.accounts ?? []).map((a) => ({
        id: a.id,
        name: a.name,
        currency: a.currency,
      })),
    [accountsData],
  );

  const toggleSort = (key: HoldingSortKey) => {
    setHoldingsPage(1);
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };

  const filteredHoldings = useMemo(() => {
    const list = portfolio?.holdings ?? [];
    const q = search.trim().toLowerCase();
    const filtered = list.filter((h) => {
      if (kindFilter === 'market' && h.fixedReturn) return false;
      if (kindFilter === 'fixed' && !h.fixedReturn) return false;
      if (assetFilter !== 'all' && h.assetType !== (assetFilter as AssetType)) return false;
      if (!q) return true;
      return (
        h.symbol.toLowerCase().includes(q) ||
        h.name.toLowerCase().includes(q) ||
        h.exchange.toLowerCase().includes(q)
      );
    });

    const mult = sortDir === 'desc' ? -1 : 1;
    return [...filtered].sort((a, b) => {
      if (sortKey === 'name') return a.symbol.localeCompare(b.symbol) * mult;
      if (sortKey === 'pnl') return (a.unrealizedPnlMinor - b.unrealizedPnlMinor) * mult;
      if (sortKey === 'pnlPercent') return (a.unrealizedPnlPercent - b.unrealizedPnlPercent) * mult;
      if (sortKey === 'dayChange') return (a.dayChangePercent - b.dayChangePercent) * mult;
      if (sortKey === 'xirr') {
        const ax = a.xirrPercent ?? Number.NEGATIVE_INFINITY;
        const bx = b.xirrPercent ?? Number.NEGATIVE_INFINITY;
        return (ax - bx) * mult;
      }
      return (a.currentValueMinor - b.currentValueMinor) * mult;
    });
  }, [portfolio, search, assetFilter, kindFilter, sortKey, sortDir]);

  const filteredTotals = useMemo(() => {
    let investedMinor = 0;
    let currentValueMinor = 0;
    let weightPercent = 0;
    for (const h of filteredHoldings) {
      investedMinor += h.investedMinor;
      currentValueMinor += h.currentValueMinor;
      weightPercent += h.allocationPercent;
    }
    const unrealizedPnlMinor = currentValueMinor - investedMinor;
    const unrealizedPnlPercent = investedMinor > 0 ? (unrealizedPnlMinor / investedMinor) * 100 : 0;
    return {
      investedMinor,
      currentValueMinor,
      unrealizedPnlMinor,
      unrealizedPnlPercent,
      weightPercent,
    };
  }, [filteredHoldings]);

  const holdingsTotalPages = Math.max(1, Math.ceil(filteredHoldings.length / holdingsPageSize));
  const safeHoldingsPage = Math.min(holdingsPage, holdingsTotalPages);
  const pagedHoldings = useMemo(
    () =>
      filteredHoldings.slice(
        (safeHoldingsPage - 1) * holdingsPageSize,
        safeHoldingsPage * holdingsPageSize,
      ),
    [filteredHoldings, safeHoldingsPage, holdingsPageSize],
  );

  const movers = useMemo(() => {
    if (!portfolio) return [];
    const seen = new Set<string>();
    const combined: HoldingDTO[] = [];
    for (const h of [...portfolio.topGainers, ...portfolio.topLosers]) {
      if (seen.has(h.id)) continue;
      seen.add(h.id);
      combined.push(h);
    }
    return combined;
  }, [portfolio]);

  async function openAiExplain(holding: HoldingDTO) {
    setAiTarget(holding);
    setAiResult(null);
    setAiError(null);
    try {
      const res = await analyzeMutation.mutateAsync(holding.id);
      setAiResult(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to analyze holding');
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Investments"
        description="Live portfolio valuation, XIRR performance, SIP tracker, watchlist, and grounded market context."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`${API_ROUTES.EXPORT}?type=investments&format=xlsx`}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-medium text-fg-secondary transition-colors hover:bg-surface-subtle hover:text-fg"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="whitespace-nowrap">Export</span>
            </a>
            <Button
              variant="secondary"
              size="sm"
              loading={auditMutation.isPending}
              disabled={!portfolio || portfolio.holdings.length === 0}
              onClick={() => auditMutation.mutate()}
            >
              <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span className="whitespace-nowrap">AI Portfolio Audit</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={refreshMutation.isPending}
              onClick={() => refreshMutation.mutate()}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="whitespace-nowrap">Refresh Prices</span>
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setPrefill(null);
                setAddModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="whitespace-nowrap">Add Holding</span>
            </Button>
          </div>
        }
      />

      {/* Upcoming Maturities Banner (60-day countdown) */}
      {upcomingMaturities.length > 0 ? (
        <Card className="space-y-2.5 border-accent/30 bg-accent-soft/10 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-accent">
              <CalendarClock className="h-4 w-4" aria-hidden="true" />
              <span>
                {upcomingMaturities.length} Upcoming Maturit
                {upcomingMaturities.length === 1 ? 'y' : 'ies'} (within 60 days)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setTab('fixed')}
              className="text-xs font-medium text-accent hover:underline"
            >
              View Fixed-Tenure
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {upcomingMaturities.slice(0, 3).map((item) => (
              <div
                key={item.holdingId}
                className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface/80 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-fg">{item.name}</p>
                  <p className="text-fg-muted">
                    {item.isOverdue
                      ? `Matured ${Math.abs(item.daysRemaining)}d ago`
                      : `In ${item.daysRemaining} day${item.daysRemaining === 1 ? '' : 's'} · ${item.maturityDate}`}
                  </p>
                </div>
                <span className="shrink-0 font-semibold text-gain tabular-nums">
                  {formatMoney(item.projectedPayoutMinor, { currency: item.currency as 'INR' })}
                </span>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {/* Unread Loss Alerts & SIP Reminders Banner */}
      {portfolio && portfolio.unreadAlerts.length > 0 ? (
        <Card className="space-y-2.5 border-warning/35 bg-warning-soft/15 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-warning">
              <Bell className="h-4 w-4" aria-hidden="true" />
              <span>
                {portfolio.unreadAlerts.length} Investment Alert
                {portfolio.unreadAlerts.length > 1 ? 's' : ''}
              </span>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => dismissAlertsMutation.mutate({ markAll: true })}
            >
              Dismiss all
            </Button>
          </div>
          <div className="divide-y divide-line">
            {portfolio.unreadAlerts.slice(0, 4).map((alert) => (
              <div
                key={alert.id}
                className="flex items-start justify-between gap-3 py-2 text-xs first:pt-0 last:pb-0"
              >
                <div className="space-y-0.5">
                  <div className="font-medium text-fg">{alert.title}</div>
                  <div className="text-fg-muted">{alert.message}</div>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss alert"
                  onClick={() => dismissAlertsMutation.mutate({ alertIds: [alert.id] })}
                  className="shrink-0 rounded-md p-1 text-fg-muted hover:text-fg"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {/* Top KPI Cards */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
      ) : isError ? (
        <ErrorState message={error.message} onRetry={() => void refetch()} />
      ) : portfolio ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <StatCard
              label="Current Value"
              value={portfolio.currentValueMinor}
              format="currency"
              currency={portfolio.currency}
              subtitle={`Invested ${formatMoney(portfolio.totalInvestedMinor, { currency: portfolio.currency })}`}
              icon={<Briefcase className="h-4 w-4" aria-hidden="true" />}
            />
            <StatCard
              label="Day Change"
              value={portfolio.dayChangeMinor}
              format="currency"
              currency={portfolio.currency}
              deltaPercent={portfolio.dayChangePercent}
              deltaLabel="today"
              icon={
                portfolio.dayChangeMinor >= 0 ? (
                  <TrendingUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <TrendingDown className="h-4 w-4" aria-hidden="true" />
                )
              }
            />
            <StatCard
              label="Total P&L"
              value={portfolio.totalPnlMinor}
              format="currency"
              currency={portfolio.currency}
              deltaPercent={portfolio.totalPnlPercent}
              deltaLabel="overall"
              icon={
                portfolio.totalPnlMinor >= 0 ? (
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
                )
              }
            />
            <StatCard
              label="Portfolio XIRR"
              value={portfolio.xirrPercent ?? 0}
              format="percent"
              subtitle={
                portfolio.xirrPercent !== null
                  ? 'Annualized cash-flow return'
                  : 'Needs >= 2 dated cash flows'
              }
              icon={<TrendingUp className="h-4 w-4" aria-hidden="true" />}
            />
            <StatCard
              label="Unrealized P&L"
              value={portfolio.unrealizedPnlMinor}
              format="currency"
              currency={portfolio.currency}
              subtitle={`Realized ${formatMoney(portfolio.realizedPnlMinor, { currency: portfolio.currency })} · Div/Int ${formatMoney(portfolio.totalDividendInterestMinor, { currency: portfolio.currency })}`}
              icon={<CalendarClock className="h-4 w-4" aria-hidden="true" />}
            />
          </div>

          {/* Market-Linked vs Fixed-Tenure Composition Bar */}
          {portfolio.holdings.length > 0 ? (
            <Card className="p-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-accent" aria-hidden="true" />
                      <span className="text-xs font-semibold text-fg">
                        Market-Linked ({portfolioSplit.marketCount})
                      </span>
                      <span className="font-mono text-[11px] text-fg-muted tabular-nums">
                        {portfolioSplit.marketShare.toFixed(1)}%
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-fg-muted tabular-nums">
                      Invested{' '}
                      {formatMoney(portfolioSplit.marketInvested, { currency: portfolio.currency })}
                      {' · '}P&L{' '}
                      <span
                        className={cn(
                          'font-medium',
                          portfolioSplit.marketPnl >= 0 ? 'text-gain' : 'text-loss',
                        )}
                      >
                        {portfolioSplit.marketPnl >= 0 ? '+' : ''}
                        {formatMoney(portfolioSplit.marketPnl, { currency: portfolio.currency })}
                      </span>
                    </p>
                  </div>
                  <p className="shrink-0 font-mono text-sm font-semibold text-fg tabular-nums">
                    {formatMoney(portfolioSplit.marketValue, { currency: portfolio.currency })}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-line pt-3 md:border-t-0 md:border-l md:pt-0 md:pl-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-gain" aria-hidden="true" />
                      <span className="text-xs font-semibold text-fg">
                        Fixed-Tenure ({portfolioSplit.fixedCount})
                      </span>
                      <span className="font-mono text-[11px] text-fg-muted tabular-nums">
                        {portfolioSplit.fixedShare.toFixed(1)}%
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-fg-muted tabular-nums">
                      Invested{' '}
                      {formatMoney(portfolioSplit.fixedInvested, { currency: portfolio.currency })}
                      {' · '}Projected{' '}
                      <span className="font-medium text-gain">
                        {formatMoney(portfolioSplit.fixedProjectedPayout, {
                          currency: portfolio.currency,
                        })}
                      </span>
                    </p>
                  </div>
                  <p className="shrink-0 font-mono text-sm font-semibold text-fg tabular-nums">
                    {formatMoney(portfolioSplit.fixedValue, { currency: portfolio.currency })}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
                <div
                  className="h-full bg-accent transition-all duration-300"
                  style={{ width: `${portfolioSplit.marketShare}%` }}
                />
                <div
                  className="h-full bg-gain transition-all duration-300"
                  style={{ width: `${portfolioSplit.fixedShare}%` }}
                />
              </div>
            </Card>
          ) : null}

          {/* Animated Movers Ticker Strip (Gainers & Losers) */}
          {movers.length > 0 ? (
            <div className="overflow-x-auto pb-1">
              <div className="flex min-w-max items-center gap-3">
                {movers.map((item, idx) => {
                  const isGain = item.unrealizedPnlPercent >= 0;
                  return (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: idx * 0.04 }}
                    >
                      <Link
                        href={`${ROUTES.INVESTMENTS}/${item.id}`}
                        className="flex items-center gap-3 rounded-xl border border-line bg-surface/80 px-3.5 py-2 transition-colors hover:border-accent/40"
                      >
                        <span className="font-mono text-xs font-semibold text-fg">
                          {item.symbol}
                        </span>
                        <span className="font-mono text-xs text-fg-muted tabular-nums">
                          {formatMoney(item.currentPriceMinor, { currency: item.currency })}
                        </span>
                        <span
                          className={`flex items-center gap-0.5 font-mono text-xs font-medium tabular-nums ${
                            isGain ? 'text-gain' : 'text-loss'
                          }`}
                        >
                          {isGain ? (
                            <TrendingUp className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <TrendingDown className="h-3 w-3" aria-hidden="true" />
                          )}
                          {isGain ? '+' : ''}
                          {item.unrealizedPnlPercent.toFixed(2)}%
                        </span>
                      </Link>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Segmented Tabs + Stale Price Note */}
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div
              role="tablist"
              aria-label="Investments sections"
              className="bg-surface-muted/40 inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-line p-1"
            >
              {TAB_ITEMS.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => setTab(item.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      active ? 'bg-accent text-white shadow-sm' : 'text-fg-muted hover:text-fg'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {portfolio.staleCount > 0 ? (
              <div className="flex items-center gap-1.5 text-xs text-warning">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {portfolio.staleCount} holding{portfolio.staleCount > 1 ? 's' : ''} showing cached
                  or cost-basis price
                </span>
              </div>
            ) : null}
          </div>

          {/* TAB: FIXED-TENURE */}
          {tab === 'fixed' ? (
            fixedTenureHoldings.length === 0 ? (
              <EmptyState
                illustration="investmentGrowth"
                illustrationTone="info"
                title="No fixed-tenure instruments yet"
                description="Add FD, RD, PPF, NPS, or Bonds with start date, maturity date, and interest rate to track tenure completion and projected payouts."
                actionLabel="Add Fixed-Tenure Holding"
                onAction={() => {
                  setPrefill({ assetType: 'fd' });
                  setAddModalOpen(true);
                }}
              />
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <Card className="p-4">
                    <p className="text-xs text-fg-muted">Fixed Principal</p>
                    <p className="mt-1 font-mono text-base font-semibold text-fg tabular-nums">
                      {formatMoney(portfolioSplit.fixedInvested, { currency: portfolio.currency })}
                    </p>
                  </Card>
                  <Card className="p-4">
                    <p className="text-xs text-fg-muted">Current Value</p>
                    <p className="mt-1 font-mono text-base font-semibold text-fg tabular-nums">
                      {formatMoney(portfolioSplit.fixedValue, { currency: portfolio.currency })}
                    </p>
                  </Card>
                  <Card className="p-4">
                    <p className="text-xs text-fg-muted">Accrued Interest</p>
                    <p className="mt-1 font-mono text-base font-semibold text-gain tabular-nums">
                      +
                      {formatMoney(portfolioSplit.fixedAccruedGain, {
                        currency: portfolio.currency,
                      })}
                    </p>
                  </Card>
                  <Card className="p-4">
                    <p className="text-xs text-fg-muted">Projected Payout</p>
                    <p className="mt-1 font-mono text-base font-semibold text-accent tabular-nums">
                      {formatMoney(portfolioSplit.fixedProjectedPayout, {
                        currency: portfolio.currency,
                      })}
                    </p>
                  </Card>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {fixedTenureHoldings.map((h) => {
                    const fr = h.fixedReturn!;
                    const daysLeft = daysToMaturity(fr.maturityDate);
                    const progress = tenureProgressPercent(fr.startDate, fr.maturityDate);
                    const val = calculateFixedReturnValuation({
                      assetType: h.assetType,
                      principalMinor: h.investedMinor,
                      annualRatePercent: fr.annualRatePercent,
                      startDate: new Date(fr.startDate),
                      maturityDate: fr.maturityDate ? new Date(fr.maturityDate) : null,
                      compoundingFrequency: fr.compoundingFrequency,
                      monthlyInstallmentMinor: fr.monthlyInstallmentMinor,
                    });
                    const payout = val.maturityValueMinor ?? h.currentValueMinor;
                    return (
                      <Card key={h.id} className="space-y-3 p-5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <Link
                              href={`${ROUTES.INVESTMENTS}/${h.id}`}
                              className="block truncate text-sm font-semibold text-fg hover:text-accent"
                            >
                              {h.name}
                            </Link>
                            <p className="mt-0.5 text-xs text-fg-muted">
                              {ASSET_TYPE_LABELS[h.assetType]} · {fr.annualRatePercent}% p.a. ·{' '}
                              {fr.compoundingFrequency}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              daysLeft !== null && daysLeft < 0
                                ? 'bg-warning-soft/30 text-warning'
                                : 'bg-accent-soft/30 text-accent'
                            }`}
                          >
                            {daysLeft === null
                              ? 'Active'
                              : daysLeft < 0
                                ? `Matured ${Math.abs(daysLeft)}d ago`
                                : `${daysLeft}d left`}
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex justify-between text-[11px] text-fg-muted">
                            <span>Start: {fr.startDate.slice(0, 10)}</span>
                            <span className="font-medium text-fg tabular-nums">{progress}%</span>
                            <span>
                              Maturity: {fr.maturityDate ? fr.maturityDate.slice(0, 10) : '—'}
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
                            <div
                              className="h-full rounded-full bg-accent transition-all duration-300"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 border-t border-line pt-3 text-xs">
                          <div>
                            <p className="text-fg-muted">Invested</p>
                            <p className="font-semibold text-fg tabular-nums">
                              {formatMoney(h.investedMinor, { currency: h.currency })}
                            </p>
                          </div>
                          <div>
                            <p className="text-fg-muted">Current</p>
                            <p className="font-semibold text-fg tabular-nums">
                              {formatMoney(h.currentValueMinor, { currency: h.currency })}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-fg-muted">Projected</p>
                            <p className="font-semibold text-gain tabular-nums">
                              {formatMoney(payout, { currency: h.currency })}
                            </p>
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>
            )
          ) : null}

          {/* TAB 1: HOLDINGS */}
          {tab === 'holdings' ? (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <div className="relative flex-1">
                  <Search
                    className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-muted"
                    aria-hidden="true"
                  />
                  <Input
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setHoldingsPage(1);
                    }}
                    placeholder="Search symbol, fund name, or exchange..."
                    className="pl-9"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center rounded-xl border border-line bg-surface-subtle p-1">
                    {(
                      [
                        ['all', 'All'],
                        ['market', 'Market'],
                        ['fixed', 'Fixed'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setKindFilter(id);
                          setHoldingsPage(1);
                        }}
                        className={cn(
                          'h-8 cursor-pointer rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors',
                          kindFilter === id
                            ? 'border border-line bg-surface text-fg shadow-xs'
                            : 'text-fg-muted hover:text-fg',
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="w-full sm:w-52">
                    <Select
                      aria-label="Filter by asset class"
                      value={assetFilter}
                      onChange={(e) => {
                        setAssetFilter(e.target.value);
                        setHoldingsPage(1);
                      }}
                      options={ASSET_FILTER_OPTIONS}
                    />
                  </div>
                </div>
              </div>

              {filteredHoldings.length === 0 ? (
                <EmptyState
                  illustration={
                    search || assetFilter !== 'all' ? 'searchNotFound' : 'investmentGrowth'
                  }
                  illustrationTone="gain"
                  title="No holdings found"
                  description="Add Indian stocks, mutual funds (AMFI code), ETFs, crypto, gold, or fixed deposits to track live P&L and XIRR."
                  actionLabel="Add First Holding"
                  onAction={() => {
                    setPrefill(null);
                    setAddModalOpen(true);
                  }}
                />
              ) : (
                <Card className="overflow-hidden">
                  {/* Desktop Table */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-line bg-surface-subtle/50 text-xs text-fg-muted">
                          <th className="px-4 py-3 font-medium">
                            <button
                              type="button"
                              onClick={() => toggleSort('name')}
                              className="inline-flex cursor-pointer items-center gap-1 hover:text-fg"
                            >
                              Asset
                              <ArrowUpDown
                                className={cn('h-3 w-3', sortKey === 'name' && 'text-accent')}
                                aria-hidden="true"
                              />
                            </button>
                          </th>
                          <th className="px-3 py-3 text-right font-medium">Qty · Avg</th>
                          <th className="px-3 py-3 text-right font-medium">
                            <button
                              type="button"
                              onClick={() => toggleSort('dayChange')}
                              className="inline-flex cursor-pointer items-center gap-1 hover:text-fg"
                            >
                              LTP · Day
                              <ArrowUpDown
                                className={cn('h-3 w-3', sortKey === 'dayChange' && 'text-accent')}
                                aria-hidden="true"
                              />
                            </button>
                          </th>
                          <th className="px-3 py-3 text-right font-medium">
                            <button
                              type="button"
                              onClick={() => toggleSort('value')}
                              className="inline-flex cursor-pointer items-center gap-1 hover:text-fg"
                            >
                              Current Value
                              <ArrowUpDown
                                className={cn('h-3 w-3', sortKey === 'value' && 'text-accent')}
                                aria-hidden="true"
                              />
                            </button>
                          </th>
                          <th className="px-3 py-3 text-right font-medium">
                            <button
                              type="button"
                              onClick={() => toggleSort('pnl')}
                              className="inline-flex cursor-pointer items-center gap-1 hover:text-fg"
                            >
                              Unrealized P&L
                              <ArrowUpDown
                                className={cn('h-3 w-3', sortKey === 'pnl' && 'text-accent')}
                                aria-hidden="true"
                              />
                            </button>
                          </th>
                          <th className="px-3 py-3 text-right font-medium">
                            <button
                              type="button"
                              onClick={() => toggleSort('xirr')}
                              className="inline-flex cursor-pointer items-center gap-1 hover:text-fg"
                            >
                              XIRR
                              <ArrowUpDown
                                className={cn('h-3 w-3', sortKey === 'xirr' && 'text-accent')}
                                aria-hidden="true"
                              />
                            </button>
                          </th>
                          <th className="px-4 py-3 text-right font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line text-sm">
                        {pagedHoldings.map((h) => {
                          const isDayUp = h.dayChangePercent >= 0;
                          const isPnlUp = h.unrealizedPnlMinor >= 0;
                          return (
                            <tr key={h.id} className="hover:bg-surface-muted/30 transition-colors">
                              <td className="px-4 py-3">
                                <Link
                                  href={`${ROUTES.INVESTMENTS}/${h.id}`}
                                  className="group flex items-center gap-3"
                                >
                                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft/80 text-accent">
                                    <InvestmentAssetGlyph
                                      assetType={h.assetType}
                                      className="h-4 w-4"
                                    />
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 font-semibold text-fg transition-colors group-hover:text-accent">
                                      <span>{h.symbol}</span>
                                      <ChevronRight
                                        className="h-3.5 w-3.5 text-fg-muted"
                                        aria-hidden="true"
                                      />
                                    </div>
                                    <div className="max-w-[240px] truncate text-xs text-fg-muted">
                                      {h.name} · {ASSET_TYPE_LABELS[h.assetType]}
                                      {h.isStalePrice ? (
                                        <span className="text-warning"> · Stale price</span>
                                      ) : null}
                                    </div>
                                  </div>
                                </Link>
                              </td>
                              <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">
                                <div className="text-fg">{h.quantity.toLocaleString()}</div>
                                <div className="text-fg-muted">
                                  {formatMoney(h.avgBuyPriceMinor, { currency: h.currency })}
                                </div>
                              </td>
                              <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">
                                <div className="text-fg">
                                  {formatMoney(h.currentPriceMinor, { currency: h.currency })}
                                </div>
                                <div className={isDayUp ? 'text-gain' : 'text-loss'}>
                                  {isDayUp ? '+' : ''}
                                  {h.dayChangePercent.toFixed(2)}%
                                </div>
                              </td>
                              <td className="px-3 py-3 text-right font-mono tabular-nums">
                                <div className="font-medium text-fg">
                                  {formatMoney(h.currentValueMinor, { currency: h.currency })}
                                </div>
                                <div className="mt-1 flex items-center justify-end gap-1.5 text-[11px] text-fg-muted">
                                  <span className="h-1.5 w-12 overflow-hidden rounded-full bg-surface-subtle">
                                    <span
                                      className="block h-full rounded-full bg-accent"
                                      style={{
                                        width: `${Math.min(100, Math.max(2, h.allocationPercent))}%`,
                                      }}
                                    />
                                  </span>
                                  <span>{h.allocationPercent.toFixed(1)}%</span>
                                </div>
                              </td>
                              <td className="px-3 py-3 text-right font-mono tabular-nums">
                                <AmountText
                                  minorUnits={h.unrealizedPnlMinor}
                                  currency={h.currency}
                                  showSign
                                  className="text-sm font-medium"
                                />
                                <div className={`text-xs ${isPnlUp ? 'text-gain' : 'text-loss'}`}>
                                  {isPnlUp ? '+' : ''}
                                  {h.unrealizedPnlPercent.toFixed(2)}%
                                </div>
                              </td>
                              <td className="px-3 py-3 text-right font-mono text-xs text-fg tabular-nums">
                                {h.xirrPercent !== null
                                  ? `${h.xirrPercent >= 0 ? '+' : ''}${h.xirrPercent.toFixed(1)}%`
                                  : '—'}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => setTxTarget({ holding: h, type: 'buy' })}
                                  >
                                    Trade
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => void openAiExplain(h)}
                                  >
                                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Explain</span>
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="border-t border-line bg-surface-subtle/60 text-xs font-semibold">
                        <tr>
                          <td className="px-4 py-3 text-fg" colSpan={2}>
                            Total ({filteredHoldings.length}{' '}
                            {filteredHoldings.length === 1 ? 'holding' : 'holdings'})
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-fg-muted tabular-nums">
                            Cost{' '}
                            {formatMoney(filteredTotals.investedMinor, {
                              currency: portfolio.currency,
                            })}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-fg tabular-nums">
                            <div>
                              {formatMoney(filteredTotals.currentValueMinor, {
                                currency: portfolio.currency,
                              })}
                            </div>
                            <div className="text-[11px] font-normal text-fg-muted">
                              {filteredTotals.weightPercent.toFixed(1)}%
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">
                            <AmountText
                              minorUnits={filteredTotals.unrealizedPnlMinor}
                              currency={portfolio.currency}
                              showSign
                              className="text-xs font-semibold"
                            />
                            <div
                              className={
                                filteredTotals.unrealizedPnlPercent >= 0
                                  ? 'text-[11px] text-gain'
                                  : 'text-[11px] text-loss'
                              }
                            >
                              {filteredTotals.unrealizedPnlPercent >= 0 ? '+' : ''}
                              {filteredTotals.unrealizedPnlPercent.toFixed(2)}%
                            </div>
                          </td>
                          <td colSpan={2} />
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* Mobile Cards */}
                  <div className="divide-y divide-line md:hidden">
                    {pagedHoldings.map((h) => {
                      const isPnlUp = h.unrealizedPnlMinor >= 0;
                      return (
                        <div key={h.id} className="space-y-2.5 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <Link href={`${ROUTES.INVESTMENTS}/${h.id}`} className="min-w-0">
                              <div className="text-sm font-semibold text-fg">{h.symbol}</div>
                              <div className="truncate text-xs text-fg-muted">
                                {h.name} · {ASSET_TYPE_LABELS[h.assetType]}
                                {h.isStalePrice ? (
                                  <span className="text-warning"> · Stale</span>
                                ) : null}
                              </div>
                            </Link>
                            <div className="text-right font-mono tabular-nums">
                              <div className="text-sm font-semibold text-fg">
                                {formatMoney(h.currentValueMinor, { currency: h.currency })}
                              </div>
                              <div className={`text-xs ${isPnlUp ? 'text-gain' : 'text-loss'}`}>
                                {isPnlUp ? '+' : ''}
                                {h.unrealizedPnlPercent.toFixed(2)}%
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center justify-between text-xs text-fg-muted">
                            <span className="font-mono tabular-nums">
                              Qty {h.quantity} · Avg{' '}
                              {formatMoney(h.avgBuyPriceMinor, { currency: h.currency })}
                            </span>
                            <div className="flex items-center gap-2">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setTxTarget({ holding: h, type: 'buy' })}
                              >
                                Trade
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => void openAiExplain(h)}
                              >
                                Explain
                              </Button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {filteredHoldings.length > holdingsPageSize ? (
                    <div className="px-4 pb-4">
                      <Pagination
                        page={safeHoldingsPage}
                        totalPages={holdingsTotalPages}
                        totalItems={filteredHoldings.length}
                        pageSize={holdingsPageSize}
                        onPageChange={setHoldingsPage}
                        onPageSizeChange={(nextSize) => {
                          setHoldingsPageSize(nextSize);
                          setHoldingsPage(1);
                        }}
                      />
                    </div>
                  ) : null}
                </Card>
              )}
            </div>
          ) : null}

          {/* TAB 2: ALLOCATION & MOVERS */}
          {tab === 'allocation' ? (
            <div className="space-y-5">
              <AllocationCharts
                byAssetType={portfolio.allocationByAssetType}
                byHolding={portfolio.allocationByHolding}
                currency={portfolio.currency}
              />

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <Card className="space-y-3 p-4">
                  <h3 className="text-sm font-semibold text-fg">Top Gainers</h3>
                  {portfolio.topGainers.length === 0 ? (
                    <p className="text-xs text-fg-muted">No holdings currently in profit.</p>
                  ) : (
                    <div className="divide-y divide-line">
                      {portfolio.topGainers.map((g) => (
                        <Link
                          key={g.id}
                          href={`${ROUTES.INVESTMENTS}/${g.id}`}
                          className="flex items-center justify-between py-2.5 text-xs hover:text-accent"
                        >
                          <div>
                            <div className="font-semibold text-fg">{g.symbol}</div>
                            <div className="text-fg-muted">{g.name}</div>
                          </div>
                          <div className="text-right font-mono tabular-nums">
                            <div className="font-medium text-gain">
                              +{g.unrealizedPnlPercent.toFixed(2)}%
                            </div>
                            <div className="text-fg-muted">
                              +{formatMoney(g.unrealizedPnlMinor, { currency: g.currency })}
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </Card>

                <Card className="space-y-3 p-4">
                  <h3 className="text-sm font-semibold text-fg">Top Losers</h3>
                  {portfolio.topLosers.length === 0 ? (
                    <p className="text-xs text-fg-muted">No holdings currently in loss.</p>
                  ) : (
                    <div className="divide-y divide-line">
                      {portfolio.topLosers.map((l) => (
                        <Link
                          key={l.id}
                          href={`${ROUTES.INVESTMENTS}/${l.id}`}
                          className="flex items-center justify-between py-2.5 text-xs hover:text-accent"
                        >
                          <div>
                            <div className="font-semibold text-fg">{l.symbol}</div>
                            <div className="text-fg-muted">{l.name}</div>
                          </div>
                          <div className="text-right font-mono tabular-nums">
                            <div className="font-medium text-loss">
                              {l.unrealizedPnlPercent.toFixed(2)}%
                            </div>
                            <div className="text-fg-muted">
                              {formatMoney(l.unrealizedPnlMinor, { currency: l.currency })}
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            </div>
          ) : null}

          {/* TAB 3: SIP TRACKER */}
          {tab === 'sips' ? (
            <div className="space-y-4">
              <Card className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div>
                  <div className="text-xs text-fg-muted">Monthly SIP Commitment</div>
                  <div className="font-mono text-xl font-semibold text-fg tabular-nums">
                    {formatMoney(portfolio.monthlySipCommitmentMinor, {
                      currency: portfolio.currency,
                    })}
                  </div>
                </div>
                <div className="text-xs text-fg-muted">
                  {portfolio.activeSipsCount} active SIP schedule
                  {portfolio.activeSipsCount === 1 ? '' : 's'}
                </div>
              </Card>

              {portfolio.upcomingSips.length === 0 ? (
                <EmptyState
                  illustration="calendarBills"
                  illustrationTone="info"
                  title="No active SIP schedules"
                  description="Enable the SIP Tracker on any mutual fund, stock, or ETF holding to get upcoming reminders and one-click installment logging."
                />
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {portfolio.upcomingSips.map((sip) => {
                    const holding = portfolio.holdings.find((h) => h.id === sip.holdingId);
                    return (
                      <Card key={sip.holdingId} className="flex flex-col justify-between gap-3 p-4">
                        <div>
                          <div className="text-sm font-semibold text-fg">{sip.symbol}</div>
                          <div className="truncate text-xs text-fg-muted">
                            {sip.name} · {sip.frequency === 'monthly' ? 'Monthly' : 'Weekly'}
                          </div>
                        </div>
                        <div className="flex items-end justify-between gap-2">
                          <div className="font-mono tabular-nums">
                            <div className="text-base font-semibold text-fg">
                              {formatMoney(sip.amountMinor, { currency: sip.currency })}
                            </div>
                            <div className="text-xs text-fg-muted">
                              Next due {sip.nextRunAt.slice(0, 10)}
                            </div>
                          </div>
                          {holding ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setTxTarget({ holding, type: 'sip' })}
                            >
                              Log SIP
                            </Button>
                          ) : null}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

          {/* TAB 4: WATCHLIST */}
          {tab === 'watchlist' ? (
            <WatchlistPanel
              onAddAsHolding={(p) => {
                setPrefill(p);
                setAddModalOpen(true);
              }}
            />
          ) : null}

          {/* TAB 5: MARKET NEWS */}
          {tab === 'news' ? <MarketNewsPanel limit={14} /> : null}

          {/* Educational Disclaimer Footer */}
          <p className="flex items-center gap-1.5 pt-2 text-xs text-fg-muted">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
            <span>{INVESTMENT_DISCLAIMER}</span>
          </p>
        </>
      ) : null}

      {/* Modals & Drawers */}
      {addModalOpen ? (
        <HoldingFormModal
          open={addModalOpen}
          onClose={() => setAddModalOpen(false)}
          accounts={accountOptions}
          prefill={prefill}
        />
      ) : null}

      {txTarget ? (
        <InvestmentTxModal
          open={Boolean(txTarget)}
          onClose={() => setTxTarget(null)}
          holding={txTarget.holding}
          accounts={accountOptions}
          defaultType={txTarget.type}
        />
      ) : null}

      <HoldingAiDrawer
        open={Boolean(aiTarget)}
        onClose={() => setAiTarget(null)}
        holding={aiTarget}
        analysis={aiResult}
        loading={analyzeMutation.isPending}
        error={aiError}
        onRetry={() => {
          if (aiTarget) void openAiExplain(aiTarget);
        }}
      />

      <Modal
        open={auditOpen}
        onClose={() => setAuditOpen(false)}
        title="AI Portfolio Audit"
        description={auditResult?.disclaimer ?? INVESTMENT_DISCLAIMER}
        size="lg"
        footer={
          <Button variant="primary" onClick={() => setAuditOpen(false)}>
            Close
          </Button>
        }
      >
        {auditResult ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-line bg-surface-subtle/60 p-3.5">
                <p className="text-xs text-fg-muted">Health Score</p>
                <p className="mt-0.5 text-2xl font-semibold text-fg tabular-nums">
                  {auditResult.healthScore} / 100
                </p>
              </div>
              <div className="rounded-xl border border-line bg-surface-subtle/60 p-3.5">
                <p className="text-xs text-fg-muted">Diversification</p>
                <p className="mt-1 text-sm font-semibold text-accent">
                  {auditResult.diversificationRating}
                </p>
              </div>
              <div className="rounded-xl border border-line bg-surface-subtle/60 p-3.5">
                <p className="text-xs text-fg-muted">Analysis Source</p>
                <p className="mt-1 text-sm font-semibold text-fg">
                  {auditResult.source === 'ai'
                    ? `AI (${auditResult.model ?? auditResult.provider})`
                    : 'Smart Rules'}
                </p>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-fg-secondary">
              {auditResult.portfolioSummary}
            </p>

            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-fg">Key Educational Checkpoints</p>
              <ul className="list-disc space-y-1 pl-4 text-xs text-fg-muted">
                {auditResult.topActionables.map((item, idx) => (
                  <li key={`${idx}-${item.slice(0, 12)}`}>{item}</li>
                ))}
              </ul>
            </div>

            {auditResult.holdingsReview.length > 0 ? (
              <div className="overflow-x-auto rounded-xl border border-line">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-line bg-surface-subtle">
                    <tr>
                      <th className="px-3 py-2 font-medium text-fg-muted">Holding</th>
                      <th className="px-3 py-2 text-right font-medium text-fg-muted">Return</th>
                      <th className="px-3 py-2 font-medium text-fg-muted">Status</th>
                      <th className="px-3 py-2 font-medium text-fg-muted">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {auditResult.holdingsReview.map((row) => (
                      <tr key={row.symbol}>
                        <td className="px-3 py-2 font-medium whitespace-nowrap text-fg">
                          {row.symbol}
                        </td>
                        <td
                          className={`px-3 py-2 text-right whitespace-nowrap tabular-nums ${
                            row.unrealizedPnlPercent >= 0 ? 'text-gain' : 'text-loss'
                          }`}
                        >
                          {row.unrealizedPnlPercent >= 0 ? '+' : ''}
                          {row.unrealizedPnlPercent.toFixed(1)}%
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              row.status === 'Review'
                                ? 'bg-loss-soft/30 text-loss'
                                : row.status === 'Monitor'
                                  ? 'bg-warning-soft/30 text-warning'
                                  : 'bg-gain-soft/20 text-gain'
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-fg-muted">{row.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
