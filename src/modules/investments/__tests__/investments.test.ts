import { describe, expect, it } from 'bun:test';
import {
  advanceSipDate,
  buildPortfolioAllocations,
  calculateFixedReturnValuation,
  calculateXirr,
  classifyHeadlineSentiment,
  evaluateLossAlert,
  recomputeHoldingLedger,
} from '@/modules/investments/calculations';
import { MarketDataService, resolveYahooTicker, type MarketQuoteProvider } from '@/modules/investments/market-data';
import { parseGoogleNewsRss } from '@/modules/investments/news';
import {
  createHoldingSchema,
  createInvestmentTransactionSchema,
  watchlistAddSchema,
} from '@/modules/investments/schema';
import type { HoldingDTO } from '@/modules/investments/schema';

describe('XIRR & Portfolio Ledger Pure Calculations', () => {
  it('calculateXirr computes exact ~12% annualized return for a 1-year lump-sum investment', () => {
    const xirr = calculateXirr([
      { amount: -10_000_000, date: new Date('2025-01-01T00:00:00.000Z') },
      { amount: 11_200_000, date: new Date('2026-01-01T00:00:00.000Z') },
    ]);
    expect(xirr).not.toBeNull();
    expect(Math.abs((xirr ?? 0) - 12)).toBeLessThan(0.15);
  });

  it('calculateXirr handles irregular SIP cashflows and dividends accurately', () => {
    const xirr = calculateXirr([
      { amount: -1_000_000, date: new Date('2025-01-01T00:00:00.000Z') },
      { amount: -1_000_000, date: new Date('2025-04-01T00:00:00.000Z') },
      { amount: -1_000_000, date: new Date('2025-07-01T00:00:00.000Z') },
      { amount: 50_000, date: new Date('2025-10-01T00:00:00.000Z') },
      { amount: 3_400_000, date: new Date('2026-01-01T00:00:00.000Z') },
    ]);
    expect(xirr).not.toBeNull();
    expect(xirr!).toBeGreaterThan(15);
    expect(xirr!).toBeLessThan(28);
  });

  it('calculateXirr returns null when all cashflows have the same sign or span < 1 day', () => {
    expect(
      calculateXirr([
        { amount: -100_000, date: new Date('2025-01-01T00:00:00.000Z') },
        { amount: -200_000, date: new Date('2025-06-01T00:00:00.000Z') },
      ]),
    ).toBeNull();

    expect(
      calculateXirr([
        { amount: -100_000, date: new Date('2025-01-01T00:00:00.000Z') },
        { amount: 110_000, date: new Date('2025-01-01T06:00:00.000Z') },
      ]),
    ).toBeNull();
  });

  it('recomputeHoldingLedger tracks weighted average buy cost, realized P&L, fees, and dividends', () => {
    const ledger = recomputeHoldingLedger([
      {
        type: 'buy',
        quantity: 10,
        priceMinor: 100_000, // ₹1,000
        feesMinor: 5_000, // ₹50
        date: new Date('2025-01-10T00:00:00.000Z'),
      },
      {
        type: 'buy',
        quantity: 10,
        priceMinor: 120_000, // ₹1,200
        feesMinor: 5_000,
        date: new Date('2025-03-10T00:00:00.000Z'),
      },
      {
        type: 'sell',
        quantity: 5,
        priceMinor: 150_000, // ₹1,500 -> proceeds 750,000 - 2,000 fees = 748,000
        feesMinor: 2_000,
        date: new Date('2025-06-10T00:00:00.000Z'),
      },
      {
        type: 'dividend',
        quantity: 0,
        priceMinor: 15_000,
        feesMinor: 0,
        date: new Date('2025-07-01T00:00:00.000Z'),
      },
    ]);

    // Total cost of 20 units = 2,210,000 -> avg = 110,500
    // Sold 5 units cost = 552,500; net proceeds = 748,000 -> realized P&L = 195,500
    expect(ledger.quantity).toBe(15);
    expect(ledger.avgBuyPriceMinor).toBe(110_500);
    expect(ledger.investedMinor).toBe(1_657_500);
    expect(ledger.realizedPnlMinor).toBe(195_500);
    expect(ledger.totalFeesMinor).toBe(12_000);
    expect(ledger.totalDividendInterestMinor).toBe(15_000);
    expect(ledger.cashFlows).toHaveLength(4);
  });
});

describe('Fixed-Return Valuation, SIP Scheduler, Loss Alerts & Allocations', () => {
  it('computes quarterly compounded FD value and maturity deterministically', () => {
    const res = calculateFixedReturnValuation({
      assetType: 'fd',
      principalMinor: 10_000_000, // ₹1,00,000
      annualRatePercent: 8,
      startDate: new Date('2025-01-01T00:00:00.000Z'),
      maturityDate: new Date('2027-01-01T00:00:00.000Z'),
      compoundingFrequency: 'quarterly',
      monthlyInstallmentMinor: null,
      asOf: new Date('2026-01-01T00:00:00.000Z'),
    });

    // 1 year at 8% compounded quarterly: 100000 * (1.02)^4 = 108243.22 -> 10,824,322 paise
    expect(Math.abs(res.currentValueMinor - 10_824_322)).toBeLessThan(150);
    expect(res.accruedInterestMinor).toBeGreaterThan(800_000);
    expect(res.maturityValueMinor).toBeGreaterThan(11_700_000);
  });

  it('advances monthly SIP date past reference date while preserving day clamping', () => {
    const next = advanceSipDate(
      new Date('2026-01-10T00:00:00.000Z'),
      'monthly',
      10,
      new Date('2026-02-15T00:00:00.000Z'),
    );
    expect(next.toISOString().slice(0, 10)).toBe('2026-03-10');
  });

  it('evaluates loss alerts accurately against user threshold', () => {
    const triggered = evaluateLossAlert({
      avgBuyPriceMinor: 100_000,
      currentPriceMinor: 88_000,
      lossAlertThresholdPercent: 10,
    });
    expect(triggered.triggered).toBe(true);
    expect(triggered.dropPercent).toBe(12);

    const safe = evaluateLossAlert({
      avgBuyPriceMinor: 100_000,
      currentPriceMinor: 95_000,
      lossAlertThresholdPercent: 10,
    });
    expect(safe.triggered).toBe(false);
  });

  it('builds allocation slices summing to 100%', () => {
    const baseHolding = {
      id: 'h1',
      assetType: 'stock' as const,
      symbol: 'TCS',
      name: 'TCS',
      exchange: 'NSE',
      quantity: 10,
      avgBuyPriceMinor: 300_000,
      currentPriceMinor: 350_000,
      dayChangeMinor: 0,
      dayChangePercent: 0,
      investedMinor: 3_000_000,
      currentValueMinor: 3_500_000,
      unrealizedPnlMinor: 500_000,
      unrealizedPnlPercent: 16.67,
      realizedPnlMinor: 0,
      totalFeesMinor: 0,
      totalDividendInterestMinor: 0,
      xirrPercent: null,
      allocationPercent: 0,
      currency: 'INR' as const,
      accountId: null,
      notes: '',
      fixedReturn: null,
      sip: null,
      lossAlertThresholdPercent: null,
      autoPostIncome: false,
      priceProvider: 'yahoo-finance',
      isStalePrice: false,
      staleReason: null,
      priceFetchedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } satisfies HoldingDTO;

    const { byAssetType } = buildPortfolioAllocations([
      baseHolding,
      { ...baseHolding, id: 'h2', assetType: 'gold', symbol: 'GOLD', currentValueMinor: 1_500_000 },
    ]);

    expect(byAssetType).toHaveLength(2);
    expect(byAssetType[0].sharePercent).toBe(70);
    expect(byAssetType[1].sharePercent).toBe(30);
  });
});

describe('MarketDataService Pluggable Providers, News Parser & Zod Schemas', () => {
  it('resolves Yahoo Finance tickers cleanly for NSE, BSE, Crypto, and Bullion', () => {
    expect(resolveYahooTicker('TCS', 'stock', 'NSE')).toBe('TCS.NS');
    expect(resolveYahooTicker('RELIANCE', 'stock', 'BSE')).toBe('RELIANCE.BO');
    expect(resolveYahooTicker('BTC', 'crypto', 'COINGECKO')).toBe('BTC-USD');
    expect(resolveYahooTicker('GOLD24K', 'gold', 'MCX')).toBe('GC=F');
    expect(resolveYahooTicker('AAPL', 'stock', 'NASDAQ')).toBe('AAPL');
  });

  it('MarketDataService falls back to secondary pluggable provider when primary returns null', async () => {
    const failingPrimary: MarketQuoteProvider = {
      name: 'primary-mock',
      supports: () => true,
      fetchQuote: async () => null,
    };
    const healthyFallback: MarketQuoteProvider = {
      name: 'fallback-mock',
      supports: () => true,
      fetchQuote: async () => ({
        priceMajor: 4120.5,
        changeMajor: 45.25,
        changePercent: 1.11,
        currency: 'INR',
        provider: 'fallback-mock',
        fetchedAt: new Date('2026-06-01T10:00:00.000Z'),
      }),
    };

    const service = new MarketDataService([failingPrimary, healthyFallback]);
    const quote = await service.getQuote({
      symbol: 'TCS',
      assetType: 'stock',
      exchange: 'NSE',
      currency: 'INR',
      forceRefresh: true,
    });

    expect(quote).not.toBeNull();
    expect(quote?.provider).toBe('fallback-mock');
    expect(quote?.priceMinor).toBe(412_050);
    expect(quote?.isStale).toBe(false);
  });

  it('parses Google News RSS safely, blocks unsafe javascript: URLs, and classifies sentiment', () => {
    const xml = `
      <rss><channel>
        <item>
          <title><![CDATA[TCS profit jumps 14% on strong cloud growth - Economic Times]]></title>
          <link>https://economictimes.indiatimes.com/tcs-q4</link>
          <pubDate>Thu, 10 Dec 2026 09:00:00 GMT</pubDate>
        </item>
        <item>
          <title>Malicious link item</title>
          <link>javascript:alert(1)</link>
        </item>
      </channel></rss>
    `;
    const items = parseGoogleNewsRss(xml, 'TCS', 5);
    expect(items).toHaveLength(1);
    expect(items[0].source).toBe('Economic Times');
    expect(items[0].sentiment).toBe('positive');
    expect(classifyHeadlineSentiment('Shares slump 8% after earnings miss')).toBe('negative');
    expect(classifyHeadlineSentiment('Board schedules annual general meeting')).toBe('neutral');
  });

  it('validates createHoldingSchema, createInvestmentTransactionSchema, and watchlistAddSchema', () => {
    const badFd = createHoldingSchema.safeParse({
      assetType: 'fd',
      symbol: 'HDFCFD',
      name: 'HDFC 1Y FD',
      quantity: 1,
      avgBuyPrice: 10_000_000,
    });
    expect(badFd.success).toBe(false);

    const goodStock = createHoldingSchema.safeParse({
      assetType: 'stock',
      symbol: 'infy',
      name: 'Infosys Ltd',
      exchange: 'nse',
      quantity: 25,
      avgBuyPrice: 150_000,
      currency: 'INR',
    });
    expect(goodStock.success).toBe(true);
    if (goodStock.success) {
      expect(goodStock.data.symbol).toBe('INFY');
      expect(goodStock.data.exchange).toBe('NSE');
    }

    const badTx = createInvestmentTransactionSchema.safeParse({
      holdingId: '507f1f77bcf86cd799439011',
      type: 'buy',
      quantity: 0,
      price: 100_000,
      date: '2026-01-01',
    });
    expect(badTx.success).toBe(false);

    const goodWatch = watchlistAddSchema.safeParse({
      symbol: 'btc',
      name: 'Bitcoin',
      assetType: 'crypto',
      exchange: 'coingecko',
      currency: 'INR',
    });
    expect(goodWatch.success).toBe(true);
  });
});
