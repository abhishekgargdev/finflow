import {
  ASSET_TYPE_COLORS,
  ASSET_TYPE_LABELS,
  FIXED_RETURN_ASSET_TYPES,
  type AssetType,
  type CompoundingFrequency,
  type InvestmentTransactionType,
  type NewsSentiment,
  type SipFrequency,
} from '@/constants/investments';
import type { AllocationSliceDTO, HoldingDTO } from '@/modules/investments/schema';

export interface XirrCashFlow {
  /** Negative for investor outflows (buys/SIP/fees), positive for inflows (sells/dividends/current value). */
  amount: number;
  date: Date;
}

export interface LedgerTransactionInput {
  type: InvestmentTransactionType;
  quantity: number;
  /** Integer minor units: unit price for buy/sell/sip; total payout for dividend/interest. */
  priceMinor: number;
  feesMinor: number;
  date: Date;
}

export interface HoldingLedgerResult {
  quantity: number;
  avgBuyPriceMinor: number;
  investedMinor: number;
  realizedPnlMinor: number;
  totalFeesMinor: number;
  totalDividendInterestMinor: number;
  cashFlows: XirrCashFlow[];
}

export interface FixedReturnValuationInput {
  assetType: AssetType;
  principalMinor: number;
  annualRatePercent: number;
  startDate: Date;
  maturityDate: Date | null;
  compoundingFrequency: CompoundingFrequency;
  monthlyInstallmentMinor: number | null;
  asOf?: Date;
}

export interface FixedReturnValuationResult {
  currentValueMinor: number;
  accruedInterestMinor: number;
  dailyAccrualMinor: number;
  dailyChangePercent: number;
  maturityValueMinor: number | null;
}

const MS_PER_DAY = 86_400_000;

/**
 * Computes Extended Internal Rate of Return (XIRR) for irregular cash flows.
 * Returns annualized rate as a percentage (e.g. 14.25 for 14.25% p.a.), or null if undefined.
 * Uses Newton-Raphson first with a safeguarded bisection fallback for convergence reliability.
 */
export function calculateXirr(cashFlows: XirrCashFlow[]): number | null {
  const valid = cashFlows
    .filter(
      (cf) =>
        Number.isFinite(cf.amount) && Math.abs(cf.amount) > 0 && !Number.isNaN(cf.date.getTime()),
    )
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  if (valid.length < 2) return null;

  let hasPositive = false;
  let hasNegative = false;
  for (const cf of valid) {
    if (cf.amount > 0) hasPositive = true;
    if (cf.amount < 0) hasNegative = true;
  }
  if (!hasPositive || !hasNegative) return null;

  const t0 = valid[0].date.getTime();
  const totalSpanDays = (valid[valid.length - 1].date.getTime() - t0) / MS_PER_DAY;
  if (totalSpanDays < 1) return null;

  const yearFractions = valid.map((cf) => (cf.date.getTime() - t0) / (MS_PER_DAY * 365));

  const npv = (rate: number): number => {
    let sum = 0;
    for (let i = 0; i < valid.length; i += 1) {
      sum += valid[i].amount / Math.pow(1 + rate, yearFractions[i]);
    }
    return sum;
  };

  const dNpv = (rate: number): number => {
    let sum = 0;
    for (let i = 0; i < valid.length; i += 1) {
      const t = yearFractions[i];
      if (t === 0) continue;
      sum -= (t * valid[i].amount) / Math.pow(1 + rate, t + 1);
    }
    return sum;
  };

  // Phase 1: Newton-Raphson across multiple sensible initial guesses
  const guesses = [0.12, 0.0, 0.3, -0.2, 0.6];
  for (const initialGuess of guesses) {
    let rate = initialGuess;
    for (let iter = 0; iter < 60; iter += 1) {
      if (rate <= -0.9999 || rate > 100) break;
      const value = npv(rate);
      if (Math.abs(value) < 1e-4) {
        return Math.round(rate * 10_000) / 100;
      }
      const derivative = dNpv(rate);
      if (!Number.isFinite(derivative) || Math.abs(derivative) < 1e-10) break;
      const next = rate - value / derivative;
      if (!Number.isFinite(next) || next <= -0.9999 || next > 100) break;
      if (Math.abs(next - rate) < 1e-7) {
        return Math.round(next * 10_000) / 100;
      }
      rate = next;
    }
  }

  // Phase 2: Bracketed bisection fallback
  let low = -0.99;
  let high = 10.0;
  let fLow = npv(low);
  let fHigh = npv(high);
  if (!Number.isFinite(fLow) || !Number.isFinite(fHigh) || fLow * fHigh > 0) {
    return null;
  }

  for (let iter = 0; iter < 100; iter += 1) {
    const mid = (low + high) / 2;
    const fMid = npv(mid);
    if (!Number.isFinite(fMid)) return null;
    if (Math.abs(fMid) < 1e-4 || Math.abs(high - low) < 1e-7) {
      return Math.round(mid * 10_000) / 100;
    }
    if (fLow * fMid <= 0) {
      high = mid;
      fHigh = fMid;
    } else {
      low = mid;
      fLow = fMid;
    }
  }

  return Math.round(((low + high) / 2) * 10_000) / 100;
}

/**
 * Recomputes holding quantity, weighted average buy price, realized P&L, fees,
 * dividend/interest income, and XIRR cashflows from ordered transactions.
 */
export function recomputeHoldingLedger(
  transactions: LedgerTransactionInput[],
): HoldingLedgerResult {
  const ordered = [...transactions].sort((a, b) => a.date.getTime() - b.date.getTime());

  let quantity = 0;
  let costBasisMinor = 0;
  let realizedPnlMinor = 0;
  let totalFeesMinor = 0;
  let totalDividendInterestMinor = 0;
  const cashFlows: XirrCashFlow[] = [];

  for (const tx of ordered) {
    const fees = Math.max(0, Math.trunc(tx.feesMinor));
    totalFeesMinor += fees;

    if (tx.type === 'buy' || tx.type === 'sip') {
      const qty = Math.max(0, tx.quantity);
      const grossMinor = Math.round(qty * tx.priceMinor);
      const totalOutflow = grossMinor + fees;
      quantity = roundQuantity(quantity + qty);
      costBasisMinor += totalOutflow;
      cashFlows.push({ amount: -totalOutflow, date: tx.date });
    } else if (tx.type === 'sell') {
      const sellQty = Math.min(quantity, Math.max(0, tx.quantity));
      if (sellQty <= 0) continue;
      const avgCostPerUnit = quantity > 0 ? costBasisMinor / quantity : 0;
      const costOfSoldMinor = Math.round(avgCostPerUnit * sellQty);
      const netProceedsMinor = Math.round(sellQty * tx.priceMinor) - fees;
      realizedPnlMinor += netProceedsMinor - costOfSoldMinor;
      quantity = roundQuantity(Math.max(0, quantity - sellQty));
      costBasisMinor = quantity === 0 ? 0 : Math.max(0, costBasisMinor - costOfSoldMinor);
      cashFlows.push({ amount: netProceedsMinor, date: tx.date });
    } else if (tx.type === 'dividend' || tx.type === 'interest') {
      const netPayout = Math.max(0, Math.trunc(tx.priceMinor) - fees);
      totalDividendInterestMinor += netPayout;
      if (netPayout > 0) {
        cashFlows.push({ amount: netPayout, date: tx.date });
      }
    }
  }

  const avgBuyPriceMinor = quantity > 0 ? Math.round(costBasisMinor / quantity) : 0;

  return {
    quantity,
    avgBuyPriceMinor,
    investedMinor: Math.max(0, Math.round(costBasisMinor)),
    realizedPnlMinor: Math.round(realizedPnlMinor),
    totalFeesMinor,
    totalDividendInterestMinor,
    cashFlows,
  };
}

export function roundQuantity(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

export function isFixedReturnAsset(assetType: AssetType): boolean {
  return (FIXED_RETURN_ASSET_TYPES as readonly string[]).includes(assetType);
}

function periodsPerYear(freq: CompoundingFrequency): number {
  if (freq === 'monthly') return 12;
  if (freq === 'quarterly') return 4;
  return 1;
}

/**
 * Computes deterministic current value and accrued interest for fixed-return assets
 * (FD, RD, PPF, NPS, Bond) without relying on external live market feeds.
 */
export function calculateFixedReturnValuation(
  input: FixedReturnValuationInput,
): FixedReturnValuationResult {
  const now = input.asOf ?? new Date();
  const effectiveEnd =
    input.maturityDate && input.maturityDate.getTime() < now.getTime() ? input.maturityDate : now;

  const principal = Math.max(0, Math.trunc(input.principalMinor));
  const rate = Math.max(0, input.annualRatePercent) / 100;
  const elapsedDays = Math.max(
    0,
    (effectiveEnd.getTime() - input.startDate.getTime()) / MS_PER_DAY,
  );
  const years = elapsedDays / 365;
  const n = periodsPerYear(input.compoundingFrequency);

  const computeAtYears = (tYears: number): number => {
    if (tYears <= 0 || rate === 0) {
      if (
        input.assetType === 'rd' &&
        input.monthlyInstallmentMinor &&
        input.monthlyInstallmentMinor > 0
      ) {
        const months = Math.max(1, Math.floor(tYears * 12));
        return Math.round(input.monthlyInstallmentMinor * months);
      }
      return principal;
    }

    if (
      input.assetType === 'rd' &&
      input.monthlyInstallmentMinor &&
      input.monthlyInstallmentMinor > 0
    ) {
      // Recurring deposit: each monthly installment compounds for its remaining duration
      const months = Math.max(1, Math.floor(tYears * 12));
      const pmt = input.monthlyInstallmentMinor;
      let total = 0;
      for (let m = 0; m < months; m += 1) {
        const remainingYears = (months - m) / 12;
        total += pmt * Math.pow(1 + rate / n, n * remainingYears);
      }
      return Math.round(total);
    }

    return Math.round(principal * Math.pow(1 + rate / n, n * tYears));
  };

  const currentValueMinor = computeAtYears(years);
  const prevDayValueMinor = computeAtYears(Math.max(0, (elapsedDays - 1) / 365));
  const investedBase =
    input.assetType === 'rd' && input.monthlyInstallmentMinor && input.monthlyInstallmentMinor > 0
      ? Math.round(input.monthlyInstallmentMinor * Math.max(1, Math.floor(years * 12)))
      : principal;

  const accruedInterestMinor = Math.max(0, currentValueMinor - investedBase);
  const dailyAccrualMinor = Math.max(0, currentValueMinor - prevDayValueMinor);
  const dailyChangePercent =
    prevDayValueMinor > 0 ? Math.round((dailyAccrualMinor / prevDayValueMinor) * 10_000) / 100 : 0;

  let maturityValueMinor: number | null = null;
  if (input.maturityDate && input.maturityDate.getTime() > input.startDate.getTime()) {
    const maturityYears =
      (input.maturityDate.getTime() - input.startDate.getTime()) / (MS_PER_DAY * 365);
    maturityValueMinor = computeAtYears(maturityYears);
  }

  return {
    currentValueMinor,
    accruedInterestMinor,
    dailyAccrualMinor,
    dailyChangePercent,
    maturityValueMinor,
  };
}

/**
 * Generates a deterministic compounding value curve for fixed-return holdings
 * so the Holding Detail chart renders cleanly without external feeds.
 */
export function buildFixedReturnHistorySeries(
  input: FixedReturnValuationInput,
  points = 24,
): Array<{ timestamp: string; label: string; priceMinor: number }> {
  const now = input.asOf ?? new Date();
  const startMs = input.startDate.getTime();
  const endMs = Math.max(startMs + MS_PER_DAY, now.getTime());
  const stepMs = (endMs - startMs) / Math.max(1, points - 1);

  const series: Array<{ timestamp: string; label: string; priceMinor: number }> = [];
  for (let i = 0; i < points; i += 1) {
    const d = new Date(startMs + stepMs * i);
    const val = calculateFixedReturnValuation({ ...input, asOf: d });
    series.push({
      timestamp: d.toISOString(),
      label: d.toISOString().slice(0, 10),
      priceMinor: val.currentValueMinor,
    });
  }
  return series;
}

/**
 * Advances a SIP's nextRunAt strictly past `referenceDate` preserving day-of-month clamping.
 */
export function advanceSipDate(
  currentRun: Date,
  frequency: SipFrequency,
  dayOfMonth: number,
  referenceDate: Date = new Date(),
): Date {
  const next = new Date(currentRun.getTime());
  const safeDay = Math.min(28, Math.max(1, dayOfMonth));

  let guard = 0;
  while (next.getTime() <= referenceDate.getTime() && guard < 120) {
    guard += 1;
    if (frequency === 'weekly') {
      next.setUTCDate(next.getUTCDate() + 7);
    } else {
      next.setUTCMonth(next.getUTCMonth() + 1);
      next.setUTCDate(safeDay);
    }
  }
  return next;
}

/**
 * Builds allocation breakdowns by asset type and by individual holding.
 */
export function buildPortfolioAllocations(holdings: HoldingDTO[]): {
  byAssetType: AllocationSliceDTO[];
  byHolding: AllocationSliceDTO[];
} {
  const totalValue = holdings.reduce((sum, h) => sum + Math.max(0, h.currentValueMinor), 0);

  const typeMap = new Map<AssetType, { valueMinor: number; investedMinor: number }>();
  for (const h of holdings) {
    const cur = typeMap.get(h.assetType) ?? { valueMinor: 0, investedMinor: 0 };
    cur.valueMinor += Math.max(0, h.currentValueMinor);
    cur.investedMinor += Math.max(0, h.investedMinor);
    typeMap.set(h.assetType, cur);
  }

  const byAssetType: AllocationSliceDTO[] = Array.from(typeMap.entries())
    .map(([assetType, agg]) => ({
      key: assetType,
      label: ASSET_TYPE_LABELS[assetType],
      valueMinor: agg.valueMinor,
      investedMinor: agg.investedMinor,
      sharePercent: totalValue > 0 ? Math.round((agg.valueMinor / totalValue) * 10_000) / 100 : 0,
      color: ASSET_TYPE_COLORS[assetType],
    }))
    .sort((a, b) => b.valueMinor - a.valueMinor);

  const byHolding: AllocationSliceDTO[] = [...holdings]
    .filter((h) => h.currentValueMinor > 0)
    .sort((a, b) => b.currentValueMinor - a.currentValueMinor)
    .slice(0, 12)
    .map((h) => ({
      key: h.id,
      label: `${h.symbol} · ${h.name}`,
      valueMinor: h.currentValueMinor,
      investedMinor: h.investedMinor,
      sharePercent:
        totalValue > 0 ? Math.round((h.currentValueMinor / totalValue) * 10_000) / 100 : 0,
      color: ASSET_TYPE_COLORS[h.assetType],
    }));

  return { byAssetType, byHolding };
}

/**
 * Checks whether a holding has fallen past its user-configured loss threshold percentage.
 */
export function evaluateLossAlert(params: {
  avgBuyPriceMinor: number;
  currentPriceMinor: number;
  lossAlertThresholdPercent: number | null;
}): { triggered: boolean; dropPercent: number } {
  if (
    params.lossAlertThresholdPercent === null ||
    params.lossAlertThresholdPercent <= 0 ||
    params.avgBuyPriceMinor <= 0 ||
    params.currentPriceMinor <= 0
  ) {
    return { triggered: false, dropPercent: 0 };
  }

  const dropPercent =
    ((params.avgBuyPriceMinor - params.currentPriceMinor) / params.avgBuyPriceMinor) * 100;
  const rounded = Math.round(dropPercent * 100) / 100;
  return {
    triggered: rounded >= params.lossAlertThresholdPercent,
    dropPercent: Math.max(0, rounded),
  };
}

const POSITIVE_KEYWORDS = [
  'surge',
  'rally',
  'rallies',
  'jumps',
  'soars',
  'record high',
  'beats',
  'outperforms',
  'upgrade',
  'bullish',
  'profit rises',
  'profit jumps',
  'gains',
  'breakout',
  'dividend',
  'expansion',
  'strong growth',
  'all-time high',
];

const NEGATIVE_KEYWORDS = [
  'plunge',
  'slump',
  'crash',
  'fall',
  'drop',
  'tumble',
  'miss',
  'downgrade',
  'bearish',
  'loss widens',
  'probe',
  'penalty',
  'lawsuit',
  'sell-off',
  'selloff',
  'warning',
  'cuts guidance',
  'decline',
  'weak',
];

/**
 * Deterministic headline sentiment classifier for market news tagging.
 */
export function classifyHeadlineSentiment(headline: string): NewsSentiment {
  const normalized = headline.toLowerCase();
  let score = 0;
  for (const kw of POSITIVE_KEYWORDS) {
    if (normalized.includes(kw)) score += 1;
  }
  for (const kw of NEGATIVE_KEYWORDS) {
    if (normalized.includes(kw)) score -= 1;
  }
  if (score > 0) return 'positive';
  if (score < 0) return 'negative';
  return 'neutral';
}

/**
 * Computes signed days until maturity (negative = overdue, 0 = matures today).
 */
export function daysToMaturity(
  maturityDate: Date | string | null | undefined,
  asOf: Date = new Date(),
): number | null {
  if (!maturityDate) return null;
  const target = maturityDate instanceof Date ? maturityDate : new Date(maturityDate);
  if (Number.isNaN(target.getTime())) return null;
  const startOfAsOf = Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate());
  const startOfTarget = Date.UTC(
    target.getUTCFullYear(),
    target.getUTCMonth(),
    target.getUTCDate(),
  );
  return Math.round((startOfTarget - startOfAsOf) / MS_PER_DAY);
}

/**
 * Computes tenure completion percentage (0..100) for a fixed-tenure instrument.
 */
export function tenureProgressPercent(
  startDate: Date | string | null | undefined,
  maturityDate: Date | string | null | undefined,
  asOf: Date = new Date(),
): number {
  if (!startDate || !maturityDate) return 0;
  const start = startDate instanceof Date ? startDate : new Date(startDate);
  const end = maturityDate instanceof Date ? maturityDate : new Date(maturityDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  const totalMs = end.getTime() - start.getTime();
  if (totalMs <= 0) return 100;
  const elapsedMs = asOf.getTime() - start.getTime();
  const pct = (elapsedMs / totalMs) * 100;
  return Math.min(100, Math.max(0, Math.round(pct * 10) / 10));
}

export interface UpcomingMaturityItem {
  holdingId: string;
  symbol: string;
  name: string;
  assetType: AssetType;
  currency: string;
  maturityDate: string;
  daysRemaining: number;
  progressPercent: number;
  projectedPayoutMinor: number;
  currentValueMinor: number;
  isOverdue: boolean;
}

/**
 * Extracts active fixed-tenure holdings maturing within `withinDays` (or already overdue),
 * sorted soonest-first.
 */
export function findUpcomingMaturities(
  holdings: readonly HoldingDTO[],
  withinDays = 60,
  asOf: Date = new Date(),
): UpcomingMaturityItem[] {
  const items: UpcomingMaturityItem[] = [];

  for (const h of holdings) {
    if (!h.fixedReturn?.maturityDate) continue;
    const daysRemaining = daysToMaturity(h.fixedReturn.maturityDate, asOf);
    if (daysRemaining === null || daysRemaining > withinDays) continue;

    const val = calculateFixedReturnValuation({
      assetType: h.assetType,
      principalMinor: h.investedMinor,
      annualRatePercent: h.fixedReturn.annualRatePercent,
      startDate: new Date(h.fixedReturn.startDate),
      maturityDate: new Date(h.fixedReturn.maturityDate),
      compoundingFrequency: h.fixedReturn.compoundingFrequency,
      monthlyInstallmentMinor: h.fixedReturn.monthlyInstallmentMinor,
      asOf,
    });

    items.push({
      holdingId: h.id,
      symbol: h.symbol,
      name: h.name,
      assetType: h.assetType,
      currency: h.currency,
      maturityDate: h.fixedReturn.maturityDate.slice(0, 10),
      daysRemaining,
      progressPercent: tenureProgressPercent(
        h.fixedReturn.startDate,
        h.fixedReturn.maturityDate,
        asOf,
      ),
      projectedPayoutMinor: val.maturityValueMinor ?? val.currentValueMinor,
      currentValueMinor: h.currentValueMinor,
      isOverdue: daysRemaining < 0,
    });
  }

  return items.sort((a, b) => a.daysRemaining - b.daysRemaining);
}
