import { getEnv } from '@/config/env';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@/constants/cache';
import { CURRENCIES, type CurrencyCode } from '@/constants/currencies';
import {
  CRYPTO_SYMBOL_TO_COINGECKO_ID,
  TROY_OUNCE_IN_GRAMS,
  type AssetType,
  type PriceChartRange,
} from '@/constants/investments';
import { logger } from '@/lib/logger';
import { connectToDatabase } from '@/lib/mongoose';
import { cacheGet, cacheSet } from '@/lib/redis';
import { isFixedReturnAsset } from '@/modules/investments/calculations';
import { PriceSnapshotModel } from '@/modules/investments/model';
import type { MarketQuoteDTO, PricePointDTO } from '@/modules/investments/schema';

export interface QuoteRequest {
  symbol: string;
  assetType: AssetType;
  exchange: string;
  currency: CurrencyCode;
  forceRefresh?: boolean;
}

export interface ProviderQuoteResult {
  priceMajor: number;
  changeMajor: number;
  changePercent: number;
  currency: CurrencyCode;
  provider: string;
  fetchedAt: Date;
}

export interface MarketQuoteProvider {
  readonly name: string;
  supports(assetType: AssetType): boolean;
  fetchQuote(req: QuoteRequest): Promise<ProviderQuoteResult | null>;
}

const REQUEST_TIMEOUT_MS = 5000;
const USER_AGENT = 'FinFlowMarketTracker/1.0 (+https://finflow.app)';

function toMinorUnits(major: number, currency: CurrencyCode): number {
  const factor = CURRENCIES[currency]?.minorUnitFactor ?? 100;
  return Math.round(major * factor);
}

async function fetchJsonWithTimeout<T>(
  url: string,
  headers: Record<string, string> = {},
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'user-agent': USER_AGENT,
        accept: 'application/json',
        ...headers,
      },
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS + 2000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { 'user-agent': USER_AGENT },
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Formats an Indian or global ticker for Yahoo Finance query conventions.
 * Example: RELIANCE on NSE -> RELIANCE.NS; TCS on BSE -> TCS.BO.
 */
export function resolveYahooTicker(symbol: string, assetType: AssetType, exchange: string): string {
  const clean = symbol.trim().toUpperCase();
  if (assetType === 'gold') return 'GC=F';
  if (assetType === 'silver') return 'SI=F';
  if (assetType === 'crypto') {
    if (clean.includes('-')) return clean;
    return `${clean}-USD`;
  }
  if (clean.includes('.') || clean.includes('=') || clean.startsWith('^')) {
    return clean;
  }
  if (exchange === 'NSE') return `${clean}.NS`;
  if (exchange === 'BSE') return `${clean}.BO`;
  return clean;
}

/**
 * Fetches live FX conversion rate (1 `from` = X `to`) with Redis 1h cache
 * and dual free providers (open.er-api.com -> frankfurter.app).
 */
export async function getForexRate(from: CurrencyCode, to: CurrencyCode): Promise<number | null> {
  if (from === to) return 1;

  const cacheKey = CACHE_KEYS.FX_RATES(from);
  let rates = await cacheGet<Record<string, number>>(cacheKey);

  if (!rates) {
    // Primary: open.er-api.com (no key required)
    const primary = await fetchJsonWithTimeout<{
      result?: string;
      rates?: Record<string, number>;
    }>(`https://open.er-api.com/v6/latest/${encodeURIComponent(from)}`);

    if (primary?.result === 'success' && primary.rates) {
      rates = primary.rates;
    } else {
      // Fallback: Frankfurter (ECB rates)
      const fallback = await fetchJsonWithTimeout<{
        rates?: Record<string, number>;
      }>(`https://api.frankfurter.app/latest?from=${encodeURIComponent(from)}`);
      if (fallback?.rates) {
        rates = { ...fallback.rates, [from]: 1 };
      }
    }

    if (rates) {
      await cacheSet(cacheKey, rates, CACHE_TTL_SECONDS.FX_RATES);
    }
  }

  const rate = rates?.[to];
  return typeof rate === 'number' && Number.isFinite(rate) && rate > 0 ? rate : null;
}

// ---------------------------------------------------------------------------
// Pluggable Provider 1: Yahoo Finance (Stocks, ETFs, Crypto fallback, Bullion)
// ---------------------------------------------------------------------------

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      meta?: {
        currency?: string;
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        previousClose?: number;
        regularMarketTime?: number;
      };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          close?: Array<number | null>;
        }>;
      };
    }>;
  };
}

export const yahooFinanceProvider: MarketQuoteProvider = {
  name: 'yahoo-finance',
  supports(assetType) {
    return assetType === 'stock' || assetType === 'etf' || assetType === 'crypto';
  },
  async fetchQuote(req) {
    const ticker = resolveYahooTicker(req.symbol, req.assetType, req.exchange);
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=5d`;
    const payload = await fetchJsonWithTimeout<YahooChartResponse>(url);
    const meta = payload?.chart?.result?.[0]?.meta;
    const price = meta?.regularMarketPrice;
    if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
      return null;
    }
    const prev = meta?.previousClose ?? meta?.chartPreviousClose ?? price;
    const change = price - prev;
    const changePercent = prev > 0 ? (change / prev) * 100 : 0;
    const rawCurrency = (meta?.currency ?? req.currency).toUpperCase();
    const detectedCurrency = (
      rawCurrency in CURRENCIES ? rawCurrency : req.currency
    ) as CurrencyCode;

    return {
      priceMajor: price,
      changeMajor: change,
      changePercent: Math.round(changePercent * 100) / 100,
      currency: detectedCurrency,
      provider: 'yahoo-finance',
      fetchedAt: meta?.regularMarketTime ? new Date(meta.regularMarketTime * 1000) : new Date(),
    };
  },
};

// ---------------------------------------------------------------------------
// Pluggable Provider 2: Twelve Data (Stocks / ETFs Fallback when key is set)
// ---------------------------------------------------------------------------

export const twelveDataProvider: MarketQuoteProvider = {
  name: 'twelve-data',
  supports(assetType) {
    return assetType === 'stock' || assetType === 'etf';
  },
  async fetchQuote(req) {
    const apiKey = getEnv().TWELVE_DATA_API_KEY;
    if (!apiKey) return null;

    const exchangeParam =
      req.exchange === 'NSE' || req.exchange === 'BSE' ? `&exchange=${encodeURIComponent(req.exchange)}` : '';
    const url = `https://api.twelvedata.com/quote?symbol=${encodeURIComponent(req.symbol)}${exchangeParam}&apikey=${encodeURIComponent(apiKey)}`;
    const payload = await fetchJsonWithTimeout<{
      close?: string;
      change?: string;
      percent_change?: string;
      currency?: string;
      status?: string;
    }>(url);

    if (!payload || payload.status === 'error' || !payload.close) return null;
    const price = Number(payload.close);
    if (!Number.isFinite(price) || price <= 0) return null;

    const change = Number(payload.change ?? 0);
    const pct = Number(payload.percent_change ?? 0);
    const rawCur = (payload.currency ?? req.currency).toUpperCase();
    const currency = (rawCur in CURRENCIES ? rawCur : req.currency) as CurrencyCode;

    return {
      priceMajor: price,
      changeMajor: Number.isFinite(change) ? change : 0,
      changePercent: Number.isFinite(pct) ? Math.round(pct * 100) / 100 : 0,
      currency,
      provider: 'twelve-data',
      fetchedAt: new Date(),
    };
  },
};

// ---------------------------------------------------------------------------
// Pluggable Provider 3: Alpha Vantage (Stocks / ETFs Fallback when key is set)
// ---------------------------------------------------------------------------

export const alphaVantageProvider: MarketQuoteProvider = {
  name: 'alpha-vantage',
  supports(assetType) {
    return assetType === 'stock' || assetType === 'etf';
  },
  async fetchQuote(req) {
    const apiKey = getEnv().ALPHA_VANTAGE_API_KEY;
    if (!apiKey) return null;

    const ticker =
      req.exchange === 'BSE'
        ? `${req.symbol}.BSE`
        : req.exchange === 'NSE'
          ? `${req.symbol}.NS`
          : req.symbol;
    const url = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(ticker)}&apikey=${encodeURIComponent(apiKey)}`;
    const payload = await fetchJsonWithTimeout<{
      'Global Quote'?: Record<string, string>;
    }>(url);

    const q = payload?.['Global Quote'];
    const price = Number(q?.['05. price']);
    if (!Number.isFinite(price) || price <= 0) return null;
    const change = Number(q?.['09. change'] ?? 0);
    const pctRaw = (q?.['10. change percent'] ?? '0').replace('%', '');
    const pct = Number(pctRaw);

    return {
      priceMajor: price,
      changeMajor: Number.isFinite(change) ? change : 0,
      changePercent: Number.isFinite(pct) ? Math.round(pct * 100) / 100 : 0,
      currency: req.currency,
      provider: 'alpha-vantage',
      fetchedAt: new Date(),
    };
  },
};

// ---------------------------------------------------------------------------
// Pluggable Provider 4: mfapi.in (Indian Mutual Fund NAV Primary)
// ---------------------------------------------------------------------------

interface MfApiResponse {
  status?: string;
  meta?: { scheme_name?: string };
  data?: Array<{ date: string; nav: string }>;
}

export const mfApiIndiaProvider: MarketQuoteProvider = {
  name: 'mfapi-in',
  supports(assetType) {
    return assetType === 'mutual_fund';
  },
  async fetchQuote(req) {
    const schemeCode = req.symbol.replace(/[^0-9]/g, '');
    if (!schemeCode) return null;

    const payload = await fetchJsonWithTimeout<MfApiResponse>(
      `https://api.mfapi.in/mf/${encodeURIComponent(schemeCode)}`,
    );
    const rows = payload?.data;
    if (!rows || rows.length === 0) return null;

    const latestNav = Number(rows[0].nav);
    if (!Number.isFinite(latestNav) || latestNav <= 0) return null;

    const prevNav = rows.length > 1 ? Number(rows[1].nav) : latestNav;
    const change = Number.isFinite(prevNav) && prevNav > 0 ? latestNav - prevNav : 0;
    const pct = Number.isFinite(prevNav) && prevNav > 0 ? (change / prevNav) * 100 : 0;

    return {
      priceMajor: latestNav,
      changeMajor: change,
      changePercent: Math.round(pct * 100) / 100,
      currency: 'INR',
      provider: 'mfapi-in',
      fetchedAt: new Date(),
    };
  },
};

// ---------------------------------------------------------------------------
// Pluggable Provider 5: AMFI India NAVAll.txt (Mutual Fund NAV Fallback)
// ---------------------------------------------------------------------------

export const amfiNavFallbackProvider: MarketQuoteProvider = {
  name: 'amfi-india',
  supports(assetType) {
    return assetType === 'mutual_fund';
  },
  async fetchQuote(req) {
    const schemeCode = req.symbol.replace(/[^0-9]/g, '');
    if (!schemeCode) return null;

    const cacheKey = CACHE_KEYS.MARKET_AMFI_ALL();
    let navMap = await cacheGet<Record<string, number>>(cacheKey);

    if (!navMap) {
      const raw = await fetchTextWithTimeout('https://www.amfiindia.com/spages/NAVAll.txt');
      if (!raw) return null;
      navMap = {};
      const lines = raw.split(/\r?\n/);
      for (const line of lines) {
        const parts = line.split(';');
        if (parts.length >= 5) {
          const code = parts[0].trim();
          const nav = Number(parts[4].trim());
          if (/^\d{4,8}$/.test(code) && Number.isFinite(nav) && nav > 0) {
            navMap[code] = nav;
          }
        }
      }
      if (Object.keys(navMap).length > 0) {
        await cacheSet(cacheKey, navMap, CACHE_TTL_SECONDS.MARKET_QUOTE_MF);
      }
    }

    const nav = navMap[schemeCode];
    if (!nav) return null;

    return {
      priceMajor: nav,
      changeMajor: 0,
      changePercent: 0,
      currency: 'INR',
      provider: 'amfi-india',
      fetchedAt: new Date(),
    };
  },
};

// ---------------------------------------------------------------------------
// Pluggable Provider 6: CoinGecko (Crypto Primary)
// ---------------------------------------------------------------------------

export const coinGeckoProvider: MarketQuoteProvider = {
  name: 'coingecko',
  supports(assetType) {
    return assetType === 'crypto';
  },
  async fetchQuote(req) {
    const coinId =
      CRYPTO_SYMBOL_TO_COINGECKO_ID[req.symbol.toUpperCase()] ?? req.symbol.toLowerCase();
    const vsCurrency = req.currency.toLowerCase();
    const apiKey = getEnv().COINGECKO_API_KEY;
    const headers: Record<string, string> = apiKey ? { 'x-cg-demo-api-key': apiKey } : {};

    const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(coinId)}&vs_currencies=${encodeURIComponent(vsCurrency)}&include_24hr_change=true`;
    const payload = await fetchJsonWithTimeout<Record<string, Record<string, number>>>(url, headers);
    const entry = payload?.[coinId];
    const price = entry?.[vsCurrency];
    if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
      return null;
    }
    const pct = entry?.[`${vsCurrency}_24h_change`] ?? 0;
    const prev = pct !== -100 ? price / (1 + pct / 100) : price;
    const change = price - prev;

    return {
      priceMajor: price,
      changeMajor: change,
      changePercent: Math.round(pct * 100) / 100,
      currency: req.currency,
      provider: 'coingecko',
      fetchedAt: new Date(),
    };
  },
};

// ---------------------------------------------------------------------------
// Pluggable Provider 7: Bullion (Gold & Silver per gram via Yahoo + GoldPrice)
// ---------------------------------------------------------------------------

export const bullionMetalsProvider: MarketQuoteProvider = {
  name: 'bullion-feed',
  supports(assetType) {
    return assetType === 'gold' || assetType === 'silver';
  },
  async fetchQuote(req) {
    // Primary: Yahoo Finance COMEX futures (USD / troy oz -> per gram -> target currency)
    const ticker = req.assetType === 'gold' ? 'GC=F' : 'SI=F';
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=5d`;
    const payload = await fetchJsonWithTimeout<YahooChartResponse>(url);
    const meta = payload?.chart?.result?.[0]?.meta;
    const ozPriceUsd = meta?.regularMarketPrice;

    if (typeof ozPriceUsd === 'number' && Number.isFinite(ozPriceUsd) && ozPriceUsd > 0) {
      const prevOzUsd = meta?.previousClose ?? meta?.chartPreviousClose ?? ozPriceUsd;
      const fx = await getForexRate('USD', req.currency);
      const rate = fx ?? (req.currency === 'USD' ? 1 : null);
      if (rate) {
        const gramPrice = (ozPriceUsd / TROY_OUNCE_IN_GRAMS) * rate;
        const prevGramPrice = (prevOzUsd / TROY_OUNCE_IN_GRAMS) * rate;
        const change = gramPrice - prevGramPrice;
        const pct = prevGramPrice > 0 ? (change / prevGramPrice) * 100 : 0;
        return {
          priceMajor: gramPrice,
          changeMajor: change,
          changePercent: Math.round(pct * 100) / 100,
          currency: req.currency,
          provider: 'yahoo-bullion',
          fetchedAt: new Date(),
        };
      }
    }

    // Fallback: goldprice.org public XAU/XAG JSON endpoint
    const gp = await fetchJsonWithTimeout<{
      items?: Array<{
        xauPrice?: number;
        xagPrice?: number;
        chgXau?: number;
        chgXag?: number;
        pcXau?: number;
        pcXag?: number;
      }>;
    }>(`https://data-asg.goldprice.org/dbXRates/${encodeURIComponent(req.currency)}`);
    const item = gp?.items?.[0];
    if (!item) return null;

    const ozPrice = req.assetType === 'gold' ? item.xauPrice : item.xagPrice;
    if (typeof ozPrice !== 'number' || !Number.isFinite(ozPrice) || ozPrice <= 0) return null;
    const chgOz = (req.assetType === 'gold' ? item.chgXau : item.chgXag) ?? 0;
    const pct = (req.assetType === 'gold' ? item.pcXau : item.pcXag) ?? 0;

    return {
      priceMajor: ozPrice / TROY_OUNCE_IN_GRAMS,
      changeMajor: chgOz / TROY_OUNCE_IN_GRAMS,
      changePercent: Math.round(pct * 100) / 100,
      currency: req.currency,
      provider: 'goldprice-org',
      fetchedAt: new Date(),
    };
  },
};

// ---------------------------------------------------------------------------
// MarketDataService Orchestrator
// ---------------------------------------------------------------------------

function ttlForAsset(assetType: AssetType): number {
  if (assetType === 'mutual_fund') return CACHE_TTL_SECONDS.MARKET_QUOTE_MF;
  if (assetType === 'gold' || assetType === 'silver') return CACHE_TTL_SECONDS.MARKET_QUOTE_METALS;
  return CACHE_TTL_SECONDS.MARKET_QUOTE_LIVE;
}

export class MarketDataService {
  private readonly providers: MarketQuoteProvider[];

  constructor(providers?: MarketQuoteProvider[]) {
    this.providers = providers ?? [
      coinGeckoProvider,
      mfApiIndiaProvider,
      amfiNavFallbackProvider,
      bullionMetalsProvider,
      yahooFinanceProvider,
      twelveDataProvider,
      alphaVantageProvider,
    ];
  }

  private getOrderedProviders(assetType: AssetType): MarketQuoteProvider[] {
    return this.providers.filter((p) => p.supports(assetType));
  }

  /**
   * Fetches a live quote via Upstash Redis cache -> ordered provider fallback chain ->
   * MongoDB PriceSnapshot stale fallback. Never invents synthetic prices.
   */
  async getQuote(req: QuoteRequest): Promise<MarketQuoteDTO | null> {
    if (isFixedReturnAsset(req.assetType) || req.assetType === 'real_estate' || req.assetType === 'other') {
      return null;
    }

    const normalizedSymbol = req.symbol.trim().toUpperCase();
    const cacheKey = CACHE_KEYS.MARKET_QUOTE(req.assetType, normalizedSymbol, req.currency);

    if (!req.forceRefresh) {
      const cached = await cacheGet<MarketQuoteDTO>(cacheKey);
      if (cached) return cached;
    }

    const providers = this.getOrderedProviders(req.assetType);
    let fresh: ProviderQuoteResult | null = null;

    for (const provider of providers) {
      try {
        const result = await provider.fetchQuote({ ...req, symbol: normalizedSymbol });
        if (result && result.priceMajor > 0) {
          fresh = result;
          break;
        }
      } catch (error) {
        logger.warn('Market provider quote attempt failed', {
          provider: provider.name,
          symbol: normalizedSymbol,
          error,
        });
      }
    }

    if (fresh) {
      // Convert quote currency into requested target currency if provider returned e.g. USD
      let priceMajor = fresh.priceMajor;
      let changeMajor = fresh.changeMajor;
      let finalCurrency = fresh.currency;

      if (fresh.currency !== req.currency) {
        const fx = await getForexRate(fresh.currency, req.currency);
        if (fx) {
          priceMajor *= fx;
          changeMajor *= fx;
          finalCurrency = req.currency;
        }
      }

      const quote: MarketQuoteDTO = {
        symbol: normalizedSymbol,
        assetType: req.assetType,
        exchange: req.exchange,
        currency: finalCurrency,
        priceMinor: toMinorUnits(priceMajor, finalCurrency),
        changeMinor: toMinorUnits(changeMajor, finalCurrency),
        changePercent: fresh.changePercent,
        provider: fresh.provider,
        isStale: false,
        staleReason: null,
        fetchedAt: fresh.fetchedAt.toISOString(),
      };

      await cacheSet(cacheKey, quote, ttlForAsset(req.assetType));
      await this.persistSnapshotThrottled(quote);
      return quote;
    }

    // Fallback to latest stored PriceSnapshot marked explicitly as stale
    const snapshot = await this.getLatestSnapshot(normalizedSymbol, req.assetType, req.currency);
    if (snapshot) {
      return {
        symbol: snapshot.symbol,
        assetType: snapshot.assetType,
        exchange: snapshot.exchange || req.exchange,
        currency: snapshot.currency,
        priceMinor: Math.trunc(snapshot.price),
        changeMinor: Math.trunc(snapshot.change),
        changePercent: snapshot.changePercent,
        provider: snapshot.provider,
        isStale: true,
        staleReason: 'Live market feed unavailable; showing last saved snapshot',
        fetchedAt: snapshot.fetchedAt.toISOString(),
      };
    }

    return null;
  }

  /**
   * Batch fetches quotes with deduplication and bounded concurrency.
   */
  async getQuotesBatch(requests: QuoteRequest[]): Promise<Map<string, MarketQuoteDTO>> {
    const uniqueMap = new Map<string, QuoteRequest>();
    for (const r of requests) {
      const key = `${r.assetType}:${r.symbol.toUpperCase()}:${r.currency}`;
      if (!uniqueMap.has(key)) uniqueMap.set(key, r);
    }

    const entries = Array.from(uniqueMap.entries());
    const results = new Map<string, MarketQuoteDTO>();
    const CONCURRENCY = 6;

    for (let i = 0; i < entries.length; i += CONCURRENCY) {
      const chunk = entries.slice(i, i + CONCURRENCY);
      const settled = await Promise.all(
        chunk.map(async ([key, req]) => {
          const quote = await this.getQuote(req);
          return [key, quote] as const;
        }),
      );
      for (const [key, quote] of settled) {
        if (quote) results.set(key, quote);
      }
    }

    return results;
  }

  /**
   * Fetches historical chart points for 1D, 1W, 1M, 1Y, ALL.
   * Uses Yahoo Finance chart API, mfapi.in NAV history, or stored PriceSnapshots.
   */
  async getPriceHistory(params: {
    symbol: string;
    assetType: AssetType;
    exchange: string;
    currency: CurrencyCode;
    range: PriceChartRange;
  }): Promise<PricePointDTO[]> {
    const normalized = params.symbol.trim().toUpperCase();
    const cacheKey = CACHE_KEYS.MARKET_HISTORY(params.assetType, normalized, params.range);
    const cached = await cacheGet<PricePointDTO[]>(cacheKey);
    if (cached && cached.length > 0) return cached;

    let points: PricePointDTO[] = [];

    if (params.assetType === 'mutual_fund') {
      points = await this.fetchMfHistory(normalized, params.range);
    } else if (
      params.assetType === 'stock' ||
      params.assetType === 'etf' ||
      params.assetType === 'crypto' ||
      params.assetType === 'gold' ||
      params.assetType === 'silver'
    ) {
      points = await this.fetchYahooHistory(params);
    }

    if (points.length === 0) {
      points = await this.fetchSnapshotHistory(normalized, params.assetType, params.range);
    }

    if (points.length > 0) {
      await cacheSet(cacheKey, points, CACHE_TTL_SECONDS.MARKET_HISTORY);
    }

    return points;
  }

  private async fetchMfHistory(symbol: string, range: PriceChartRange): Promise<PricePointDTO[]> {
    const schemeCode = symbol.replace(/[^0-9]/g, '');
    if (!schemeCode) return [];

    const payload = await fetchJsonWithTimeout<MfApiResponse>(
      `https://api.mfapi.in/mf/${encodeURIComponent(schemeCode)}`,
    );
    const rows = payload?.data;
    if (!rows || rows.length === 0) return [];

    const now = Date.now();
    const cutoffMs =
      range === '1D'
        ? now - 7 * 86_400_000
        : range === '1W'
          ? now - 14 * 86_400_000
          : range === '1M'
            ? now - 35 * 86_400_000
            : range === '1Y'
              ? now - 370 * 86_400_000
              : 0;

    const parsed: PricePointDTO[] = [];
    for (const row of rows) {
      const [dd, mm, yyyy] = row.date.split('-').map(Number);
      const nav = Number(row.nav);
      if (!dd || !mm || !yyyy || !Number.isFinite(nav) || nav <= 0) continue;
      const d = new Date(Date.UTC(yyyy, mm - 1, dd));
      if (d.getTime() < cutoffMs) continue;
      parsed.push({
        timestamp: d.toISOString(),
        label: d.toISOString().slice(0, 10),
        priceMinor: toMinorUnits(nav, 'INR'),
      });
    }

    const chronological = parsed.reverse();
    return downsamplePoints(chronological, 90);
  }

  private async fetchYahooHistory(params: {
    symbol: string;
    assetType: AssetType;
    exchange: string;
    currency: CurrencyCode;
    range: PriceChartRange;
  }): Promise<PricePointDTO[]> {
    const rangeMap: Record<PriceChartRange, { range: string; interval: string }> = {
      '1D': { range: '1d', interval: '15m' },
      '1W': { range: '5d', interval: '60m' },
      '1M': { range: '1mo', interval: '1d' },
      '1Y': { range: '1y', interval: '1wk' },
      ALL: { range: '5y', interval: '1mo' },
    };

    const { range, interval } = rangeMap[params.range];
    const ticker = resolveYahooTicker(params.symbol, params.assetType, params.exchange);
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=${interval}&range=${range}`;
    const payload = await fetchJsonWithTimeout<YahooChartResponse>(url);
    const res = payload?.chart?.result?.[0];
    const timestamps = res?.timestamp ?? [];
    const closes = res?.indicators?.quote?.[0]?.close ?? [];
    if (timestamps.length === 0 || closes.length === 0) return [];

    const rawCur = (res?.meta?.currency ?? params.currency).toUpperCase();
    const detectedCur = (rawCur in CURRENCIES ? rawCur : params.currency) as CurrencyCode;
    let multiplier = 1;
    if (params.assetType === 'gold' || params.assetType === 'silver') {
      multiplier /= TROY_OUNCE_IN_GRAMS;
    }
    if (detectedCur !== params.currency) {
      const fx = await getForexRate(detectedCur, params.currency);
      if (fx) multiplier *= fx;
    }

    const points: PricePointDTO[] = [];
    for (let i = 0; i < Math.min(timestamps.length, closes.length); i += 1) {
      const close = closes[i];
      if (typeof close !== 'number' || !Number.isFinite(close) || close <= 0) continue;
      const d = new Date(timestamps[i] * 1000);
      points.push({
        timestamp: d.toISOString(),
        label: params.range === '1D' ? d.toISOString().slice(11, 16) : d.toISOString().slice(0, 10),
        priceMinor: toMinorUnits(close * multiplier, params.currency),
      });
    }

    return downsamplePoints(points, 90);
  }

  private async fetchSnapshotHistory(
    symbol: string,
    assetType: AssetType,
    range: PriceChartRange,
  ): Promise<PricePointDTO[]> {
    await connectToDatabase();
    const now = Date.now();
    const cutoff =
      range === '1D'
        ? new Date(now - 86_400_000)
        : range === '1W'
          ? new Date(now - 7 * 86_400_000)
          : range === '1M'
            ? new Date(now - 30 * 86_400_000)
            : range === '1Y'
              ? new Date(now - 365 * 86_400_000)
              : new Date(0);

    const docs = await PriceSnapshotModel.find({
      symbol,
      assetType,
      fetchedAt: { $gte: cutoff },
    })
      .sort({ fetchedAt: 1 })
      .limit(120)
      .lean()
      .exec();

    return docs.map((d) => ({
      timestamp: d.fetchedAt.toISOString(),
      label: d.fetchedAt.toISOString().slice(0, 10),
      priceMinor: Math.trunc(d.price),
    }));
  }

  private async getLatestSnapshot(
    symbol: string,
    assetType: AssetType,
    currency: CurrencyCode,
  ) {
    await connectToDatabase();
    return PriceSnapshotModel.findOne({ symbol, assetType, currency })
      .sort({ fetchedAt: -1 })
      .lean()
      .exec();
  }

  private async persistSnapshotThrottled(quote: MarketQuoteDTO): Promise<void> {
    try {
      await connectToDatabase();
      const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
      const recent = await PriceSnapshotModel.findOne({
        symbol: quote.symbol,
        assetType: quote.assetType,
        currency: quote.currency,
        fetchedAt: { $gte: fifteenMinutesAgo },
      })
        .select({ _id: 1 })
        .lean()
        .exec();

      if (recent) return;

      await PriceSnapshotModel.create({
        symbol: quote.symbol,
        assetType: quote.assetType,
        exchange: quote.exchange,
        currency: quote.currency,
        price: quote.priceMinor,
        change: quote.changeMinor,
        changePercent: quote.changePercent,
        provider: quote.provider,
        fetchedAt: new Date(quote.fetchedAt),
      });
    } catch (error) {
      logger.warn('Could not persist PriceSnapshot', { symbol: quote.symbol, error });
    }
  }
}

function downsamplePoints(points: PricePointDTO[], maxPoints: number): PricePointDTO[] {
  if (points.length <= maxPoints) return points;
  const step = (points.length - 1) / (maxPoints - 1);
  const sampled: PricePointDTO[] = [];
  for (let i = 0; i < maxPoints; i += 1) {
    sampled.push(points[Math.round(i * step)]);
  }
  return sampled;
}

export const marketDataService = new MarketDataService();
