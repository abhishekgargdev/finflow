'use client';

import { ArrowDownRight, ArrowUpRight, Minus, RefreshCw } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { CurrencyCode } from '@/constants/currencies';
import { formatMoney } from '@/lib/money';
import type { NetWorthSummaryDTO } from '@/modules/networth/schema';

interface NetWorthHeroProps {
  summary: NetWorthSummaryDTO | undefined;
  loading: boolean;
  capturingSnapshot: boolean;
  onCaptureSnapshot: () => void;
}

function useAnimatedMinorCounter(targetMinor: number, reducedMotion: boolean): number {
  const [displayed, setDisplayed] = useState(targetMinor);
  const previousRef = useRef(targetMinor);

  useEffect(() => {
    if (reducedMotion) {
      previousRef.current = targetMinor;
      return;
    }

    const startValue = previousRef.current;
    const diff = targetMinor - startValue;
    if (diff === 0) return;

    const durationMs = 550;
    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayed(Math.round(startValue + diff * eased));

      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        previousRef.current = targetMinor;
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [targetMinor, reducedMotion]);

  return reducedMotion ? targetMinor : displayed;
}

export function NetWorthHero({
  summary,
  loading,
  capturingSnapshot,
  onCaptureSnapshot,
}: NetWorthHeroProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const targetNetWorth = summary?.breakdown.netWorthMinor ?? 0;
  const animatedNetWorth = useAnimatedMinorCounter(targetNetWorth, prefersReducedMotion);

  if (loading || !summary) {
    return (
      <Card variant="glass" padding="lg" className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2.5">
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="h-11 w-64" />
            <Skeleton className="h-4 w-52" />
          </div>
          <Skeleton className="h-10 w-40 rounded-xl" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 pt-5 border-t border-line">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="space-y-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-6 w-28" />
            </div>
          ))}
        </div>
      </Card>
    );
  }

  const currency: CurrencyCode = summary.currency;
  const { breakdown } = summary;
  const deltaMinor = summary.monthOverMonthDeltaMinor;
  const deltaPercent = summary.monthOverMonthDeltaPercent;
  const isPositiveDelta = deltaMinor !== null && deltaMinor > 0;
  const isNegativeDelta = deltaMinor !== null && deltaMinor < 0;

  const equationItems: Array<{
    key: string;
    label: string;
    sign: '+' | '−';
    amountMinor: number;
    tone: 'positive' | 'negative' | 'neutral';
    sublabel: string;
  }> = [
    {
      key: 'accounts',
      label: 'Liquid Accounts',
      sign: '+',
      amountMinor: breakdown.accountsLiquidMinor,
      tone: 'positive',
      sublabel: `${summary.counts.accounts} active`,
    },
    {
      key: 'investments',
      label: 'Investments',
      sign: '+',
      amountMinor: breakdown.investmentsMinor,
      tone: 'positive',
      sublabel: `${summary.counts.investments} holdings`,
    },
    {
      key: 'assets',
      label: 'Physical Assets',
      sign: '+',
      amountMinor: breakdown.assetsMinor,
      tone: 'positive',
      sublabel: `${summary.counts.assets} tracked`,
    },
    {
      key: 'liabilities',
      label: 'Liabilities & Cards',
      sign: '−',
      amountMinor: breakdown.liabilitiesMinor + breakdown.creditCardDebtMinor,
      tone: 'negative',
      sublabel: `${summary.counts.liabilities} recorded`,
    },
    {
      key: 'borrowed',
      label: 'Borrowed Loans',
      sign: '−',
      amountMinor: breakdown.borrowedLoansMinor,
      tone: 'negative',
      sublabel: `${summary.counts.borrowedLoans} unlinked`,
    },
  ];

  return (
    <Card
      variant="glass"
      padding="lg"
      className="relative overflow-hidden border-line-strong"
    >
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2 min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-fg-muted">
            Consolidated Net Worth
          </p>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
            <h2
              className={`text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight tabular-nums ${
                breakdown.netWorthMinor < 0 ? 'text-loss' : 'text-fg'
              }`}
            >
              {formatMoney(animatedNetWorth, { currency })}
            </h2>
            {deltaMinor !== null ? (
              <span
                className={`inline-flex items-center gap-1 text-sm font-medium tabular-nums ${
                  isPositiveDelta
                    ? 'text-gain'
                    : isNegativeDelta
                      ? 'text-loss'
                      : 'text-fg-muted'
                }`}
              >
                {isPositiveDelta ? (
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                ) : isNegativeDelta ? (
                  <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Minus className="h-4 w-4" aria-hidden="true" />
                )}
                {formatMoney(deltaMinor, { currency, showSign: true })}
                {deltaPercent !== null ? ` (${deltaPercent > 0 ? '+' : ''}${deltaPercent}%)` : ''}
                <span className="text-fg-muted font-normal ml-0.5">vs last snapshot</span>
              </span>
            ) : (
              <span className="text-xs text-fg-muted">
                Capture your first monthly snapshot to track MoM change
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-fg-muted pt-1">
            <span>
              Total Assets:{' '}
              <AmountText
                minorUnits={breakdown.totalAssetsMinor}
                currency={currency}
                kind="neutral"
                className="text-fg"
              />
            </span>
            <span>
              Total Debt:{' '}
              <AmountText
                minorUnits={breakdown.totalLiabilitiesMinor}
                currency={currency}
                kind={breakdown.totalLiabilitiesMinor > 0 ? 'expense' : 'neutral'}
                showSign={false}
              />
            </span>
            <span className="tabular-nums">
              Debt-to-Asset:{' '}
              <strong className="font-medium text-fg">{summary.debtToAssetRatioPercent}%</strong>
            </span>
            {summary.totalMonthlyEmiMinor > 0 ? (
              <span>
                Monthly EMIs:{' '}
                <AmountText
                  minorUnits={summary.totalMonthlyEmiMinor}
                  currency={currency}
                  kind="neutral"
                  className="text-fg"
                />
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            onClick={onCaptureSnapshot}
            loading={capturingSnapshot}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Record Monthly Snapshot
          </Button>
        </div>
      </div>

      {/* 5-Component Unified Formula Strip */}
      <div className="mt-6 pt-5 border-t border-line grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-5 gap-y-4">
        {equationItems.map((item) => (
          <div key={item.key} className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-fg-muted">
              <span
                className={`font-semibold tabular-nums ${
                  item.tone === 'negative' ? 'text-loss' : 'text-gain'
                }`}
              >
                {item.sign}
              </span>
              <span className="truncate">{item.label}</span>
            </div>
            <div className="mt-1">
              <AmountText
                minorUnits={item.amountMinor}
                currency={currency}
                kind="neutral"
                className="text-base sm:text-lg font-semibold text-fg"
              />
            </div>
            <p className="text-[11px] text-fg-muted mt-0.5">{item.sublabel}</p>
          </div>
        ))}
      </div>
    </Card>
  );
}
