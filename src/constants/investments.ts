export const ASSET_TYPES = [
  'stock',
  'mutual_fund',
  'etf',
  'crypto',
  'gold',
  'silver',
  'fd',
  'rd',
  'ppf',
  'nps',
  'bond',
  'real_estate',
  'other',
] as const;

export type AssetType = (typeof ASSET_TYPES)[number];

export const FIXED_RETURN_ASSET_TYPES: readonly AssetType[] = [
  'fd',
  'rd',
  'ppf',
  'nps',
  'bond',
] as const;

export const LIVE_FEED_ASSET_TYPES: readonly AssetType[] = [
  'stock',
  'mutual_fund',
  'etf',
  'crypto',
  'gold',
  'silver',
] as const;

export const ASSET_TYPE_LABELS: Record<AssetType, string> = {
  stock: 'Stocks',
  mutual_fund: 'Mutual Funds',
  etf: 'ETFs',
  crypto: 'Crypto',
  gold: 'Gold',
  silver: 'Silver',
  fd: 'Fixed Deposit',
  rd: 'Recurring Deposit',
  ppf: 'PPF',
  nps: 'NPS',
  bond: 'Bonds',
  real_estate: 'Real Estate',
  other: 'Other',
};

export const ASSET_TYPE_COLORS: Record<AssetType, string> = {
  stock: '#38bdf8',
  mutual_fund: '#818cf8',
  etf: '#34d399',
  crypto: '#f59e0b',
  gold: '#eab308',
  silver: '#94a3b8',
  fd: '#10b981',
  rd: '#14b8a6',
  ppf: '#06b6d4',
  nps: '#6366f1',
  bond: '#a78bfa',
  real_estate: '#fb7185',
  other: '#64748b',
};

export const INVESTMENT_EXCHANGES = [
  'NSE',
  'BSE',
  'NASDAQ',
  'NYSE',
  'AMFI',
  'COINGECKO',
  'MCX',
  'MANUAL',
] as const;

export type InvestmentExchange = (typeof INVESTMENT_EXCHANGES)[number];

export const INVESTMENT_TRANSACTION_TYPES = [
  'buy',
  'sell',
  'dividend',
  'sip',
  'interest',
] as const;

export type InvestmentTransactionType = (typeof INVESTMENT_TRANSACTION_TYPES)[number];

export const COMPOUNDING_FREQUENCIES = ['monthly', 'quarterly', 'yearly'] as const;
export type CompoundingFrequency = (typeof COMPOUNDING_FREQUENCIES)[number];

export const SIP_FREQUENCIES = ['weekly', 'monthly'] as const;
export type SipFrequency = (typeof SIP_FREQUENCIES)[number];

export const PRICE_CHART_RANGES = ['1D', '1W', '1M', '1Y', 'ALL'] as const;
export type PriceChartRange = (typeof PRICE_CHART_RANGES)[number];

export const NEWS_SENTIMENTS = ['positive', 'neutral', 'negative'] as const;
export type NewsSentiment = (typeof NEWS_SENTIMENTS)[number];

export const INVESTMENT_ALERT_TYPES = ['loss_alert', 'sip_reminder'] as const;
export type InvestmentAlertType = (typeof INVESTMENT_ALERT_TYPES)[number];

export const INVESTMENT_DISCLAIMER = 'Educational information, not financial advice.' as const;

/** Default CoinGecko ID mapping for common crypto ticker symbols. */
export const CRYPTO_SYMBOL_TO_COINGECKO_ID: Record<string, string> = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  SOL: 'solana',
  BNB: 'binancecoin',
  XRP: 'ripple',
  ADA: 'cardano',
  DOGE: 'dogecoin',
  MATIC: 'matic-network',
  POL: 'matic-network',
  AVAX: 'avalanche-2',
  DOT: 'polkadot',
  LINK: 'chainlink',
  LTC: 'litecoin',
  USDT: 'tether',
  USDC: 'usd-coin',
};

/** 1 troy ounce in grams for converting international bullion prices to INR/gram. */
export const TROY_OUNCE_IN_GRAMS = 31.1034768;

export const INVESTMENT_LIMITS = {
  MAX_HOLDINGS_PER_USER: 500,
  MAX_WATCHLIST_SYMBOLS: 50,
  MAX_BATCH_QUOTES: 40,
  MAX_NEWS_ITEMS: 24,
  STALE_QUOTE_STOCK_SECONDS: 300,
  STALE_QUOTE_MF_SECONDS: 60 * 60 * 24,
} as const;
