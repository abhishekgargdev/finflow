import { describe, expect, it } from 'bun:test';
import {
  assembleNetWorthHistorySeries,
  buildAssetAllocationSlices,
  calculateAssetGainLoss,
  calculateProjectedAssetValueMinor,
  computeDebtToAssetRatio,
  computeNetWorthBreakdown,
  computeNetWorthDeltaPercent,
  evaluateValuationFreshness,
} from '../calculations';
import {
  createAssetSchema,
  createLiabilitySchema,
  isSafeAssetDocumentUrl,
  type NetWorthHistoryPointDTO,
} from '../schema';

describe('Net Worth calculations', () => {
  it('computes consolidated net worth across all five balance-sheet components in integer minor units', () => {
    const breakdown = computeNetWorthBreakdown({
      accountsLiquidMinor: 500_000_00, // 5,00,000
      creditCardDebtMinor: 25_000_00, // 25,000
      investmentsMinor: 1_200_000_00, // 12,00,000
      assetsMinor: 4_500_000_00, // 45,00,000
      liabilitiesMinor: 2_000_000_00, // 20,00,000
      borrowedLoansMinor: 150_000_00, // 1,50,000
    });

    expect(breakdown.accountsNetMinor).toBe(475_000_00);
    expect(breakdown.totalAssetsMinor).toBe(6_200_000_00);
    expect(breakdown.totalLiabilitiesMinor).toBe(2_175_000_00);
    expect(breakdown.netWorthMinor).toBe(4_025_000_00);
    expect(Number.isInteger(breakdown.netWorthMinor)).toBe(true);
  });

  it('projects appreciating and depreciating non-market asset values accurately', () => {
    const purchaseDate = new Date('2024-01-01T00:00:00.000Z');
    const asOf = new Date('2026-01-01T00:00:00.000Z'); // ~2 years

    const appreciated = calculateProjectedAssetValueMinor({
      purchaseValueMinor: 100_000_00,
      purchaseDate,
      appreciationRate: 10,
      depreciationRate: null,
      asOf,
    });
    // 100,000 * 1.1^2 = 121,000 (within 0.2% due to 365.25 day year)
    expect(appreciated).toBeGreaterThan(120_500_00);
    expect(appreciated).toBeLessThan(121_500_00);

    const depreciated = calculateProjectedAssetValueMinor({
      purchaseValueMinor: 100_000_00,
      purchaseDate,
      appreciationRate: null,
      depreciationRate: 20,
      asOf,
    });
    // 100,000 * 0.8^2 = 64,000
    expect(depreciated).toBeGreaterThan(63_500_00);
    expect(depreciated).toBeLessThan(64_500_00);
  });

  it('calculates asset gain/loss minor units and percentage safely including zero cost basis', () => {
    const gain = calculateAssetGainLoss(500_000, 625_000);
    expect(gain.gainLossMinor).toBe(125_000);
    expect(gain.gainLossPercent).toBe(25);

    const zeroCost = calculateAssetGainLoss(0, 100_000);
    expect(zeroCost.gainLossMinor).toBe(100_000);
    expect(zeroCost.gainLossPercent).toBe(0);
  });

  it('evaluates 6-month (180-day) valuation staleness threshold', () => {
    const asOf = new Date('2026-07-15T00:00:00.000Z');
    const fresh = evaluateValuationFreshness(new Date('2026-04-01T00:00:00.000Z'), asOf);
    expect(fresh.needsValuationReview).toBe(false);
    expect(fresh.daysSinceLastValuation).toBeLessThan(180);

    const stale = evaluateValuationFreshness(new Date('2026-01-01T00:00:00.000Z'), asOf);
    expect(stale.needsValuationReview).toBe(true);
    expect(stale.daysSinceLastValuation).toBeGreaterThanOrEqual(180);
  });

  it('builds sorted asset allocation slices whose percentages sum close to 100%', () => {
    const slices = buildAssetAllocationSlices({
      accountsLiquidMinor: 200_000,
      investmentsMinor: 300_000,
      assetsByType: new Map([
        ['property', 400_000],
        ['gold_physical', 100_000],
      ]),
    });

    expect(slices).toHaveLength(4);
    expect(slices[0].key).toBe('asset:property');
    expect(slices[0].sharePercent).toBe(40);
    const totalPct = slices.reduce((sum, s) => sum + s.sharePercent, 0);
    expect(totalPct).toBe(100);
  });

  it('assembles net worth history series deduplicating current month and slicing by range', () => {
    const mkPoint = (monthKey: string, nw: number): NetWorthHistoryPointDTO => ({
      monthKey,
      label: monthKey,
      snapshotDate: `${monthKey}-01T00:00:00.000Z`,
      accountsMinor: nw,
      investmentsMinor: 0,
      assetsMinor: 0,
      totalAssetsMinor: nw,
      liabilitiesMinor: 0,
      borrowedLoansMinor: 0,
      creditCardDebtMinor: 0,
      totalLiabilitiesMinor: 0,
      netWorthMinor: nw,
      source: 'cron',
    });

    const stored = [
      mkPoint('2025-11', 100),
      mkPoint('2025-12', 120),
      mkPoint('2026-01', 140),
      mkPoint('2026-02', 160),
      mkPoint('2026-03', 180),
      mkPoint('2026-04', 200),
      mkPoint('2026-05', 220),
    ];
    const liveCurrent = { ...mkPoint('2026-05', 250), source: 'live' as const };

    const series6m = assembleNetWorthHistorySeries({
      storedPoints: stored,
      liveCurrentPoint: liveCurrent,
      range: '6m',
    });

    expect(series6m).toHaveLength(6);
    expect(series6m[0].monthKey).toBe('2025-12');
    expect(series6m[series6m.length - 1].netWorthMinor).toBe(250);
  });

  it('computes debt-to-asset ratio and MoM delta percentage safely across edge cases', () => {
    expect(computeDebtToAssetRatio(1_000_000, 250_000)).toBe(25);
    expect(computeDebtToAssetRatio(0, 50_000)).toBe(100);
    expect(computeDebtToAssetRatio(0, 0)).toBe(0);
    expect(computeNetWorthDeltaPercent(120_000, 100_000)).toBe(20);
    expect(computeNetWorthDeltaPercent(50_000, 0)).toBeNull();
    expect(computeNetWorthDeltaPercent(50_000, null)).toBeNull();
  });

  it('validates asset/liability schemas and rejects unsafe document attachment URLs', () => {
    expect(isSafeAssetDocumentUrl('https://docs.example.com/deed.pdf')).toBe(true);
    expect(isSafeAssetDocumentUrl('/documents/deed-123')).toBe(true);
    expect(isSafeAssetDocumentUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeAssetDocumentUrl('http://127.0.0.1:8080/internal')).toBe(false);
    expect(isSafeAssetDocumentUrl('https://169.254.169.254/latest/meta-data')).toBe(false);

    const conflictingRates = createAssetSchema.safeParse({
      name: 'Apartment',
      type: 'property',
      purchaseDate: '2024-01-01',
      purchaseValue: 1_000_000,
      currentValue: 1_100_000,
      appreciationRate: 5,
      depreciationRate: 3,
    });
    expect(conflictingRates.success).toBe(false);

    const validLiability = createLiabilitySchema.safeParse({
      name: 'HDFC Home Loan',
      type: 'home_loan',
      outstanding: 500_000_00,
      interestRate: 8.5,
      emi: 45_000_00,
    });
    expect(validLiability.success).toBe(true);
  });
});
