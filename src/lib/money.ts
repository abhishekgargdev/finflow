import { CURRENCIES, DEFAULT_CURRENCY, type CurrencyCode, type CurrencyConfig } from '@/constants/currencies';

/**
 * Returns currency configuration metadata for a currency code, falling back to INR.
 */
export function getCurrencyConfig(currency: CurrencyCode = DEFAULT_CURRENCY): CurrencyConfig {
  return CURRENCIES[currency] ?? CURRENCIES[DEFAULT_CURRENCY];
}

/**
 * Formats integer digit groups with Indian lakh/crore comma separation (e.g. 12,34,567).
 */
export function formatIndianGrouping(integerDigits: string): string {
  const clean = integerDigits.replace(/[^\d]/g, '');
  if (clean.length <= 3) return clean;
  const lastThree = clean.slice(-3);
  const rest = clean.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${lastThree}`;
}

/**
 * Converts a major-unit decimal value (or string) into integer minor units (e.g. paise/cents).
 * String-based scaling avoids IEEE-754 floating-point drift on values like 19.99 * 100.
 */
export function toMinor(
  majorAmount: number | string,
  currency: CurrencyCode = DEFAULT_CURRENCY,
): number {
  const config = getCurrencyConfig(currency);
  const digits = config.minorUnitDigits;

  const raw = typeof majorAmount === 'number' ? majorAmount.toFixed(digits) : majorAmount.trim();
  const cleaned = raw.replace(/[,\s]/g, '');

  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) {
    throw new RangeError(`Invalid monetary amount: "${majorAmount}"`);
  }

  const isNegative = cleaned.startsWith('-');
  const unsigned = isNegative ? cleaned.slice(1) : cleaned;
  const [wholePart, fracPart = ''] = unsigned.split('.');

  if (digits === 0) {
    const rounded = fracPart.length > 0 && Number(fracPart[0]) >= 5 ? 1 : 0;
    const result = Number(wholePart) + rounded;
    return isNegative ? -result : result;
  }

  const paddedFrac = fracPart.padEnd(digits + 1, '0');
  const keptFrac = paddedFrac.slice(0, digits);
  const roundDigit = Number(paddedFrac[digits] ?? '0');

  let minor = Number(wholePart) * config.minorUnitFactor + Number(keptFrac);
  if (roundDigit >= 5) {
    minor += 1;
  }

  if (!Number.isSafeInteger(minor)) {
    throw new RangeError('Monetary amount exceeds safe integer precision');
  }

  return isNegative ? -minor : minor;
}

/**
 * Converts integer minor units into a major-unit numeric value for display or chart axes.
 * Never store the returned number back into the database; persist integer minor units instead.
 */
export function fromMinor(
  minorUnits: number,
  currency: CurrencyCode = DEFAULT_CURRENCY,
): number {
  if (!Number.isInteger(minorUnits)) {
    throw new RangeError(`Expected integer minor units, received ${minorUnits}`);
  }
  const config = getCurrencyConfig(currency);
  return minorUnits / config.minorUnitFactor;
}

/**
 * Converts integer minor units between two currencies using a quote rate (1 unit of from = rate units of to)
 * and accounts for differing minor-unit precision (e.g., INR 2 decimals vs JPY 0 decimals).
 */
export function convertMinorWithRate(
  amountMinor: number,
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode,
  rate: number,
): number {
  if (!Number.isInteger(amountMinor)) {
    throw new RangeError(`Expected integer minor units, received ${amountMinor}`);
  }
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new RangeError(`Invalid FX conversion rate: ${rate}`);
  }
  if (fromCurrency === toCurrency) {
    return amountMinor;
  }

  const fromCfg = getCurrencyConfig(fromCurrency);
  const toCfg = getCurrencyConfig(toCurrency);
  const converted = Math.round(
    amountMinor * (toCfg.minorUnitFactor / fromCfg.minorUnitFactor) * rate,
  );

  if (!Number.isSafeInteger(converted)) {
    throw new RangeError('Converted monetary amount exceeds safe integer precision');
  }

  return converted === 0 ? 0 : converted;
}

export interface FormatMoneyOptions {
  currency?: CurrencyCode;
  locale?: string;
  showSign?: boolean;
  compact?: boolean;
  hideDecimals?: boolean;
}

/**
 * Formats integer minor units into a localized currency string for UI display.
 */
export function formatMoney(minorUnits: number, options: FormatMoneyOptions = {}): string {
  const currency = options.currency ?? DEFAULT_CURRENCY;
  const config = getCurrencyConfig(currency);
  const locale = options.locale ?? config.locale;
  const safeMinor = Math.trunc(minorUnits);
  const major = safeMinor / config.minorUnitFactor;

  const formatter = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: config.code,
    notation: options.compact ? 'compact' : 'standard',
    minimumFractionDigits: options.hideDecimals || options.compact ? 0 : config.minorUnitDigits,
    maximumFractionDigits: options.hideDecimals ? 0 : options.compact ? 1 : config.minorUnitDigits,
    signDisplay: options.showSign ? 'exceptZero' : 'auto',
  });

  return formatter.format(major);
}

/**
 * Safely adds multiple integer minor-unit amounts while enforcing integer integrity.
 */
export function sumMinor(amounts: readonly number[]): number {
  return amounts.reduce((total, amount) => total + Math.trunc(amount), 0);
}

/**
 * Parses a user-typed money string into integer minor units, returning null if incomplete/invalid.
 */
export function parseMoneyInput(
  input: string,
  currency: CurrencyCode = DEFAULT_CURRENCY,
): number | null {
  const stripped = input.replace(/[^\d.-]/g, '').trim();
  if (!stripped || stripped === '-' || stripped === '.' || stripped === '-.') {
    return null;
  }
  try {
    return toMinor(stripped, currency);
  } catch {
    return null;
  }
}

/**
 * Calculates percentage change between two minor-unit amounts rounded to 1 decimal place.
 */
export function percentageDelta(currentMinor: number, previousMinor: number): number {
  if (previousMinor === 0) {
    return currentMinor === 0 ? 0 : 100;
  }
  return Math.round(((currentMinor - previousMinor) / Math.abs(previousMinor)) * 1000) / 10;
}
