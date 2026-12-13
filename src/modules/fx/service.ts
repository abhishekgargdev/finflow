import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@/constants/cache';
import { DEFAULT_CURRENCY, SUPPORTED_CURRENCY_CODES, type CurrencyCode } from '@/constants/currencies';
import { emitDomainEvent } from '@/lib/events';
import { convertMinorWithRate } from '@/lib/money';
import { connectToDatabase } from '@/lib/mongoose';
import { cacheGet, cacheSet } from '@/lib/redis';
import { FxRateModel, type FxRateDocument } from '@/modules/fx/model';
import { buildFallbackRates, fetchExternalFxRates } from '@/modules/fx/provider';

export interface FxRateSnapshotDTO {
  baseCurrency: CurrencyCode;
  dateKey: string;
  source: string;
  rates: Record<CurrencyCode, number>;
  fetchedAt: string;
}

export interface FxConversionResult {
  fromCurrency: CurrencyCode;
  toCurrency: CurrencyCode;
  amountMinor: number;
  convertedMinor: number;
  rate: number;
  dateKey: string;
  source: string;
}

export function toUtcDateKey(date: Date | string = new Date()): string {
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(date)) {
    return date.slice(0, 10);
  }
  const d = date instanceof Date ? date : new Date(date);
  return d.toISOString().slice(0, 10);
}

function normalizeRatesMap(
  baseCurrency: CurrencyCode,
  rawRates: Record<string, number>,
): Record<CurrencyCode, number> {
  const fallback = buildFallbackRates(baseCurrency);
  const out = {} as Record<CurrencyCode, number>;
  for (const code of SUPPORTED_CURRENCY_CODES) {
    const val = rawRates[code];
    out[code] = typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : fallback[code];
  }
  out[baseCurrency] = 1;
  return out;
}

/**
 * Multi-currency FX service providing historical UTC-date lookup, Redis + MongoDB caching,
 * daily refresh cron orchestration, and exact minor-unit conversions.
 */
export const fxService = {
  async getRatesForDate(
    baseCurrency: CurrencyCode = DEFAULT_CURRENCY,
    dateOrKey?: Date | string,
  ): Promise<FxRateSnapshotDTO> {
    const dateKey = toUtcDateKey(dateOrKey ?? new Date());
    const cacheKey = CACHE_KEYS.FX_RATE_BY_DATE(baseCurrency, 'ALL', dateKey);

    const cached = await cacheGet<FxRateSnapshotDTO>(cacheKey);
    if (cached) {
      return cached;
    }

    await connectToDatabase();

    // 1. Exact date lookup
    let doc = await FxRateModel.findOne({ baseCurrency, dateKey }).lean<FxRateDocument>().exec();

    // 2. Historical fallback to most recent prior stored date when exact historical date is absent
    if (!doc && dateKey < toUtcDateKey(new Date())) {
      doc = await FxRateModel.findOne({
        baseCurrency,
        dateKey: { $lte: dateKey },
      })
        .sort({ dateKey: -1 })
        .lean<FxRateDocument>()
        .exec();
    }

    if (doc) {
      const dto: FxRateSnapshotDTO = {
        baseCurrency,
        dateKey: doc.dateKey,
        source: doc.source,
        rates: normalizeRatesMap(baseCurrency, doc.rates),
        fetchedAt: new Date(doc.fetchedAt).toISOString(),
      };
      await cacheSet(cacheKey, dto, CACHE_TTL_SECONDS.FX_RATE_BY_DATE);
      return dto;
    }

    // 3. Fetch live rates and store in Mongo + Redis
    const live = await fetchExternalFxRates(baseCurrency);
    const now = new Date();
    const persisted = await FxRateModel.findOneAndUpdate(
      { baseCurrency, dateKey },
      {
        $set: {
          source: live.source,
          rates: live.rates,
          fetchedAt: now,
        },
      },
      { upsert: true, returnDocument: 'after' },
    )
      .lean<FxRateDocument>()
      .exec();

    const snapshot: FxRateSnapshotDTO = {
      baseCurrency,
      dateKey,
      source: persisted?.source ?? live.source,
      rates: normalizeRatesMap(baseCurrency, persisted?.rates ?? live.rates),
      fetchedAt: (persisted?.fetchedAt ? new Date(persisted.fetchedAt) : now).toISOString(),
    };

    await cacheSet(cacheKey, snapshot, CACHE_TTL_SECONDS.FX_RATE_BY_DATE);
    await emitDomainEvent('fx.rates.updated', {
      baseCurrency,
      dateKey,
      quotesCount: SUPPORTED_CURRENCY_CODES.length,
      source: snapshot.source,
    });

    return snapshot;
  },

  async getRate(
    fromCurrency: CurrencyCode,
    toCurrency: CurrencyCode,
    dateOrKey?: Date | string,
  ): Promise<{ rate: number; dateKey: string; source: string }> {
    const dateKey = toUtcDateKey(dateOrKey ?? new Date());
    if (fromCurrency === toCurrency) {
      return { rate: 1, dateKey, source: 'identity' };
    }

    const pairCacheKey = CACHE_KEYS.FX_RATE_BY_DATE(fromCurrency, toCurrency, dateKey);
    const cachedPair = await cacheGet<{ rate: number; dateKey: string; source: string }>(pairCacheKey);
    if (cachedPair) {
      return cachedPair;
    }

    const snapshot = await this.getRatesForDate(fromCurrency, dateKey);
    const rate = snapshot.rates[toCurrency];
    const result = {
      rate,
      dateKey: snapshot.dateKey,
      source: snapshot.source,
    };

    await cacheSet(pairCacheKey, result, CACHE_TTL_SECONDS.FX_RATE_BY_DATE);
    return result;
  },

  async convertMinor(params: {
    amountMinor: number;
    fromCurrency: CurrencyCode;
    toCurrency: CurrencyCode;
    date?: Date | string;
  }): Promise<FxConversionResult> {
    const { rate, dateKey, source } = await this.getRate(
      params.fromCurrency,
      params.toCurrency,
      params.date,
    );

    const convertedMinor = convertMinorWithRate(
      params.amountMinor,
      params.fromCurrency,
      params.toCurrency,
      rate,
    );

    return {
      fromCurrency: params.fromCurrency,
      toCurrency: params.toCurrency,
      amountMinor: params.amountMinor,
      convertedMinor,
      rate,
      dateKey,
      source,
    };
  },

  async refreshDailyRates(
    baseCurrency: CurrencyCode = DEFAULT_CURRENCY,
  ): Promise<{ baseCurrency: CurrencyCode; dateKey: string; quotesCount: number; source: string }> {
    const dateKey = toUtcDateKey(new Date());
    const live = await fetchExternalFxRates(baseCurrency);
    const now = new Date();

    await connectToDatabase();
    await FxRateModel.findOneAndUpdate(
      { baseCurrency, dateKey },
      {
        $set: {
          source: live.source,
          rates: live.rates,
          fetchedAt: now,
        },
      },
      { upsert: true, returnDocument: 'after' },
    ).exec();

    const snapshot: FxRateSnapshotDTO = {
      baseCurrency,
      dateKey,
      source: live.source,
      rates: live.rates,
      fetchedAt: now.toISOString(),
    };

    await cacheSet(
      CACHE_KEYS.FX_RATE_BY_DATE(baseCurrency, 'ALL', dateKey),
      snapshot,
      CACHE_TTL_SECONDS.FX_RATE_BY_DATE,
    );

    await emitDomainEvent('fx.rates.updated', {
      baseCurrency,
      dateKey,
      quotesCount: SUPPORTED_CURRENCY_CODES.length,
      source: live.source,
    });

    return {
      baseCurrency,
      dateKey,
      quotesCount: SUPPORTED_CURRENCY_CODES.length,
      source: live.source,
    };
  },
};
