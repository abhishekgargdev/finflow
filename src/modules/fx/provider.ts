import { SUPPORTED_CURRENCY_CODES, type CurrencyCode } from '@/constants/currencies';
import { logger } from '@/lib/logger';

// Reference USD-anchored matrix used only when external FX API is unreachable in offline dev/tests
const USD_ANCHOR_RATES: Record<CurrencyCode, number> = {
  USD: 1,
  INR: 85.5,
  EUR: 0.92,
  GBP: 0.79,
  JPY: 152.0,
  AUD: 1.54,
  CAD: 1.4,
  SGD: 1.34,
  AED: 3.6725,
};

export interface ProviderFxSnapshot {
  baseCurrency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  source: 'open-er-api' | 'reference-fallback';
}

export function buildFallbackRates(baseCurrency: CurrencyCode): Record<CurrencyCode, number> {
  const baseInUsd = USD_ANCHOR_RATES[baseCurrency] || 1;
  const rates = {} as Record<CurrencyCode, number>;
  for (const code of SUPPORTED_CURRENCY_CODES) {
    rates[code] =
      code === baseCurrency
        ? 1
        : Number((USD_ANCHOR_RATES[code] / baseInUsd).toFixed(6));
  }
  return rates;
}

/**
 * Fetches live spot FX rates from open.er-api.com with timeout and safe fallback.
 */
export async function fetchExternalFxRates(
  baseCurrency: CurrencyCode,
): Promise<ProviderFxSnapshot> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`https://open.er-api.com/v6/latest/${baseCurrency}`, {
      signal: controller.signal,
      next: { revalidate: 3600 },
    });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`FX API responded with HTTP ${res.status}`);
    }

    const data = (await res.json()) as {
      result?: string;
      rates?: Record<string, number>;
    };

    if (!data.rates || typeof data.rates !== 'object') {
      throw new Error('Malformed FX API response payload');
    }

    const fallback = buildFallbackRates(baseCurrency);
    const normalized = {} as Record<CurrencyCode, number>;
    for (const code of SUPPORTED_CURRENCY_CODES) {
      const candidate = data.rates[code];
      normalized[code] =
        typeof candidate === 'number' && Number.isFinite(candidate) && candidate > 0
          ? candidate
          : fallback[code];
    }
    normalized[baseCurrency] = 1;

    return {
      baseCurrency,
      rates: normalized,
      source: 'open-er-api',
    };
  } catch (error) {
    logger.warn('External FX provider unreachable; using reference FX matrix', {
      baseCurrency,
      error,
    });
    return {
      baseCurrency,
      rates: buildFallbackRates(baseCurrency),
      source: 'reference-fallback',
    };
  }
}
