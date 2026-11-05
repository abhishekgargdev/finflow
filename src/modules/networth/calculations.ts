import {
  LIABILITY_TYPE_META,
  NET_WORTH_ALLOCATION_COLORS,
  NET_WORTH_LIMITS,
  PHYSICAL_ASSET_TYPE_META,
  type NetWorthHistoryRange,
  type PhysicalAssetType,
} from '@/constants/networth';
import type {
  NetWorthAllocationSliceDTO,
  NetWorthComponentBreakdownDTO,
  NetWorthHistoryPointDTO,
} from './schema';

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function toUtcMonthKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function formatMonthKeyLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const monthIndex = Number(mStr) - 1;
  if (!Number.isFinite(year) || monthIndex < 0 || monthIndex > 11) {
    return monthKey;
  }
  return `${MONTH_SHORT_NAMES[monthIndex]} ${String(year).slice(-2)}`;
}

export function calculateProjectedAssetValueMinor(params: {
  purchaseValueMinor: number;
  purchaseDate: Date;
  appreciationRate: number | null;
  depreciationRate: number | null;
  asOf?: Date;
}): number {
  const base = Math.max(0, Math.trunc(params.purchaseValueMinor));
  if (base === 0) return 0;

  const asOf = params.asOf ?? new Date();
  const elapsedMs = Math.max(0, asOf.getTime() - params.purchaseDate.getTime());
  const years = elapsedMs / (365.25 * DAY_MS);
  if (years <= 0) return base;

  if (params.appreciationRate && params.appreciationRate > 0) {
    const rate = params.appreciationRate / 100;
    return Math.max(0, Math.round(base * Math.pow(1 + rate, years)));
  }

  if (params.depreciationRate && params.depreciationRate > 0) {
    const rate = Math.min(0.999, params.depreciationRate / 100);
    return Math.max(0, Math.round(base * Math.pow(1 - rate, years)));
  }

  return base;
}

export function calculateAssetGainLoss(
  purchaseValueMinor: number,
  currentValueMinor: number,
): { gainLossMinor: number; gainLossPercent: number } {
  const purchase = Math.max(0, Math.trunc(purchaseValueMinor));
  const current = Math.max(0, Math.trunc(currentValueMinor));
  const gainLossMinor = current - purchase;
  const gainLossPercent =
    purchase > 0 ? Math.round((gainLossMinor / purchase) * 1000) / 10 : 0;
  return { gainLossMinor, gainLossPercent };
}

export function evaluateValuationFreshness(
  lastValuedAt: Date,
  asOf: Date = new Date(),
  thresholdDays: number = NET_WORTH_LIMITS.VALUATION_REMINDER_INTERVAL_DAYS,
): { daysSinceLastValuation: number; needsValuationReview: boolean } {
  const elapsedMs = Math.max(0, asOf.getTime() - lastValuedAt.getTime());
  const daysSinceLastValuation = Math.floor(elapsedMs / DAY_MS);
  return {
    daysSinceLastValuation,
    needsValuationReview: daysSinceLastValuation >= thresholdDays,
  };
}

export function computeNetWorthBreakdown(input: {
  accountsLiquidMinor: number;
  creditCardDebtMinor: number;
  investmentsMinor: number;
  assetsMinor: number;
  liabilitiesMinor: number;
  borrowedLoansMinor: number;
}): NetWorthComponentBreakdownDTO {
  const accountsLiquidMinor = Math.trunc(input.accountsLiquidMinor);
  const creditCardDebtMinor = Math.max(0, Math.trunc(input.creditCardDebtMinor));
  const accountsNetMinor = accountsLiquidMinor - creditCardDebtMinor;
  const investmentsMinor = Math.max(0, Math.trunc(input.investmentsMinor));
  const assetsMinor = Math.max(0, Math.trunc(input.assetsMinor));
  const liabilitiesMinor = Math.max(0, Math.trunc(input.liabilitiesMinor));
  const borrowedLoansMinor = Math.max(0, Math.trunc(input.borrowedLoansMinor));

  const totalAssetsMinor = accountsLiquidMinor + investmentsMinor + assetsMinor;
  const totalLiabilitiesMinor = creditCardDebtMinor + liabilitiesMinor + borrowedLoansMinor;
  const netWorthMinor = totalAssetsMinor - totalLiabilitiesMinor;

  return {
    accountsLiquidMinor,
    creditCardDebtMinor,
    accountsNetMinor,
    investmentsMinor,
    assetsMinor,
    liabilitiesMinor,
    borrowedLoansMinor,
    totalAssetsMinor,
    totalLiabilitiesMinor,
    netWorthMinor,
  };
}

export function computeNetWorthDeltaPercent(
  currentMinor: number,
  previousMinor: number | null,
): number | null {
  if (previousMinor === null || previousMinor === 0) return null;
  return Math.round(((currentMinor - previousMinor) / Math.abs(previousMinor)) * 1000) / 10;
}

export function computeDebtToAssetRatio(
  totalAssetsMinor: number,
  totalLiabilitiesMinor: number,
): number {
  if (totalAssetsMinor <= 0) {
    return totalLiabilitiesMinor > 0 ? 100 : 0;
  }
  return Math.round((Math.max(0, totalLiabilitiesMinor) / totalAssetsMinor) * 1000) / 10;
}

export function buildAssetAllocationSlices(params: {
  accountsLiquidMinor: number;
  investmentsMinor: number;
  assetsByType: ReadonlyMap<PhysicalAssetType, number>;
}): NetWorthAllocationSliceDTO[] {
  const rawSlices: Array<{
    key: string;
    label: string;
    bucket: 'accounts' | 'investments' | 'assets';
    valueMinor: number;
    color: string;
  }> = [];

  if (params.accountsLiquidMinor > 0) {
    rawSlices.push({
      key: 'accounts',
      label: 'Cash & Bank Accounts',
      bucket: 'accounts',
      valueMinor: Math.trunc(params.accountsLiquidMinor),
      color: NET_WORTH_ALLOCATION_COLORS.accounts,
    });
  }

  if (params.investmentsMinor > 0) {
    rawSlices.push({
      key: 'investments',
      label: 'Market Investments',
      bucket: 'investments',
      valueMinor: Math.trunc(params.investmentsMinor),
      color: NET_WORTH_ALLOCATION_COLORS.investments,
    });
  }

  for (const [type, val] of params.assetsByType.entries()) {
    const truncated = Math.max(0, Math.trunc(val));
    if (truncated <= 0) continue;
    const meta = PHYSICAL_ASSET_TYPE_META[type];
    rawSlices.push({
      key: `asset:${type}`,
      label: meta.shortLabel,
      bucket: 'assets',
      valueMinor: truncated,
      color: meta.color,
    });
  }

  rawSlices.sort((a, b) => b.valueMinor - a.valueMinor);
  const total = rawSlices.reduce((sum, s) => sum + s.valueMinor, 0);

  return rawSlices.map((slice) => ({
    ...slice,
    sharePercent: total > 0 ? Math.round((slice.valueMinor / total) * 1000) / 10 : 0,
  }));
}

export function resolveHistoryRangeMonths(range: NetWorthHistoryRange): number | null {
  switch (range) {
    case '6m':
      return 6;
    case '1y':
      return 12;
    case '2y':
      return 24;
    case 'all':
      return null;
  }
}

export function getLiabilityGroupMeta(key: string): { label: string; color: string } {
  if (key in LIABILITY_TYPE_META) {
    const meta = LIABILITY_TYPE_META[key as keyof typeof LIABILITY_TYPE_META];
    return { label: meta.shortLabel, color: meta.color };
  }
  if (key === 'borrowed_loans') {
    return { label: 'Borrowed Loans', color: '#DC2626' };
  }
  return { label: 'Other Liabilities', color: '#94A3B8' };
}

export function assembleNetWorthHistorySeries(params: {
  storedPoints: readonly NetWorthHistoryPointDTO[];
  liveCurrentPoint: NetWorthHistoryPointDTO;
  range: NetWorthHistoryRange;
}): NetWorthHistoryPointDTO[] {
  const byMonth = new Map<string, NetWorthHistoryPointDTO>();
  for (const pt of params.storedPoints) {
    byMonth.set(pt.monthKey, pt);
  }
  byMonth.set(params.liveCurrentPoint.monthKey, params.liveCurrentPoint);

  const sorted = [...byMonth.values()].sort((a, b) => a.monthKey.localeCompare(b.monthKey));
  const maxMonths = resolveHistoryRangeMonths(params.range);
  if (maxMonths === null || sorted.length <= maxMonths) {
    return sorted;
  }
  return sorted.slice(sorted.length - maxMonths);
}
