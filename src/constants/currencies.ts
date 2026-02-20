export const SUPPORTED_CURRENCY_CODES = [
  'INR',
  'USD',
  'EUR',
  'GBP',
  'JPY',
  'AUD',
  'CAD',
  'SGD',
  'AED',
] as const;

export type CurrencyCode = (typeof SUPPORTED_CURRENCY_CODES)[number];

export interface CurrencyConfig {
  code: CurrencyCode;
  name: string;
  symbol: string;
  locale: string;
  minorUnitDigits: number;
  minorUnitFactor: number;
}

export const DEFAULT_CURRENCY: CurrencyCode = 'INR';

export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  INR: {
    code: 'INR',
    name: 'Indian Rupee',
    symbol: '₹',
    locale: 'en-IN',
    minorUnitDigits: 2,
    minorUnitFactor: 100,
  },
  USD: {
    code: 'USD',
    name: 'US Dollar',
    symbol: '$',
    locale: 'en-US',
    minorUnitDigits: 2,
    minorUnitFactor: 100,
  },
  EUR: {
    code: 'EUR',
    name: 'Euro',
    symbol: '€',
    locale: 'de-DE',
    minorUnitDigits: 2,
    minorUnitFactor: 100,
  },
  GBP: {
    code: 'GBP',
    name: 'British Pound',
    symbol: '£',
    locale: 'en-GB',
    minorUnitDigits: 2,
    minorUnitFactor: 100,
  },
  JPY: {
    code: 'JPY',
    name: 'Japanese Yen',
    symbol: '¥',
    locale: 'ja-JP',
    minorUnitDigits: 0,
    minorUnitFactor: 1,
  },
  AUD: {
    code: 'AUD',
    name: 'Australian Dollar',
    symbol: 'A$',
    locale: 'en-AU',
    minorUnitDigits: 2,
    minorUnitFactor: 100,
  },
  CAD: {
    code: 'CAD',
    name: 'Canadian Dollar',
    symbol: 'C$',
    locale: 'en-CA',
    minorUnitDigits: 2,
    minorUnitFactor: 100,
  },
  SGD: {
    code: 'SGD',
    name: 'Singapore Dollar',
    symbol: 'S$',
    locale: 'en-SG',
    minorUnitDigits: 2,
    minorUnitFactor: 100,
  },
  AED: {
    code: 'AED',
    name: 'UAE Dirham',
    symbol: 'د.إ',
    locale: 'en-AE',
    minorUnitDigits: 2,
    minorUnitFactor: 100,
  },
};
