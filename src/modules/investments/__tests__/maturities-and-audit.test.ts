import { describe, expect, it } from 'vitest';
import { buildDeterministicPortfolioAudit } from '../ai-analyzer';
import { daysToMaturity, findUpcomingMaturities, tenureProgressPercent } from '../calculations';
import type { HoldingDTO } from '../schema';

function makeHolding(overrides: Partial<HoldingDTO>): HoldingDTO {
  return {
    id: 'h1',
    assetType: 'fd',
    symbol: 'ICICI_FD',
    name: 'ICICI Bank FD',
    exchange: 'MANUAL',
    quantity: 1,
    avgBuyPriceMinor: 10_000_000,
    currentPriceMinor: 10_500_000,
    dayChangeMinor: 0,
    dayChangePercent: 0,
    investedMinor: 10_000_000,
    currentValueMinor: 10_500_000,
    unrealizedPnlMinor: 500_000,
    unrealizedPnlPercent: 5,
    realizedPnlMinor: 0,
    totalDividendInterestMinor: 0,
    totalFeesMinor: 0,
    xirrPercent: 7.2,
    allocationPercent: 100,
    currency: 'INR',
    accountId: null,
    notes: '',
    fixedReturn: null,
    sip: null,
    lossAlertThresholdPercent: null,
    autoPostIncome: false,
    isStalePrice: false,
    staleReason: null,
    priceProvider: 'fixed-return',
    priceFetchedAt: '2026-01-01T00:00:00.000Z',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('Investments maturities & tenure helpers', () => {
  it('computes signed daysToMaturity and clamped tenureProgressPercent', () => {
    const asOf = new Date('2026-07-01T00:00:00.000Z');
    expect(daysToMaturity('2026-07-11', asOf)).toBe(10);
    expect(daysToMaturity('2026-06-25', asOf)).toBe(-6);
    expect(daysToMaturity(null, asOf)).toBeNull();

    expect(tenureProgressPercent('2026-01-01', '2027-01-01', asOf)).toBeCloseTo(49.6, 0);
    expect(tenureProgressPercent('2025-01-01', '2026-01-01', asOf)).toBe(100);
    expect(tenureProgressPercent('2027-01-01', '2028-01-01', asOf)).toBe(0);
  });

  it('finds upcoming and overdue fixed-tenure maturities within 60 days sorted soonest-first', () => {
    const asOf = new Date('2026-12-01T00:00:00.000Z');
    const items = findUpcomingMaturities(
      [
        makeHolding({
          id: 'far',
          name: 'Far FD',
          fixedReturn: {
            annualRatePercent: 7,
            startDate: '2025-01-01T00:00:00.000Z',
            maturityDate: '2028-01-01T00:00:00.000Z',
            compoundingFrequency: 'quarterly',
            monthlyInstallmentMinor: null,
          },
        }),
        makeHolding({
          id: 'soon',
          name: 'Soon RD',
          assetType: 'rd',
          fixedReturn: {
            annualRatePercent: 7.25,
            startDate: '2026-01-01T00:00:00.000Z',
            maturityDate: '2027-01-15T00:00:00.000Z',
            compoundingFrequency: 'quarterly',
            monthlyInstallmentMinor: 500_000,
          },
        }),
        makeHolding({
          id: 'overdue',
          name: 'Matured FD',
          fixedReturn: {
            annualRatePercent: 6.8,
            startDate: '2025-01-01T00:00:00.000Z',
            maturityDate: '2026-11-25T00:00:00.000Z',
            compoundingFrequency: 'yearly',
            monthlyInstallmentMinor: null,
          },
        }),
      ],
      60,
      asOf,
    );

    expect(items.map((i) => i.holdingId)).toEqual(['overdue', 'soon']);
    expect(items[0].isOverdue).toBe(true);
    expect(items[1].isOverdue).toBe(false);
    expect(items[1].daysRemaining).toBe(45);
  });
});

describe('Portfolio AI Audit deterministic engine', () => {
  it('scores diversification, concentration, and per-holding status cleanly', () => {
    const audit = buildDeterministicPortfolioAudit([
      makeHolding({
        id: '1',
        symbol: 'INFY',
        assetType: 'stock',
        currentValueMinor: 8_000_000,
        unrealizedPnlPercent: 12,
      }),
      makeHolding({
        id: '2',
        symbol: 'FAIL',
        assetType: 'crypto',
        currentValueMinor: 1_000_000,
        unrealizedPnlPercent: -22,
      }),
    ]);

    expect(audit.source).toBe('deterministic');
    expect(audit.healthScore).toBeGreaterThanOrEqual(10);
    expect(audit.healthScore).toBeLessThanOrEqual(100);
    expect(audit.diversificationRating).toBe('Concentrated');
    expect(audit.holdingsReview.find((h) => h.symbol === 'FAIL')?.status).toBe('Review');
    expect(audit.holdingsReview.find((h) => h.symbol === 'INFY')?.status).toBe('Monitor');
  });
});
