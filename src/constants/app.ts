export const APP_CONFIG = {
  NAME: 'FinFlow',
  SHORT_NAME: 'FinFlow',
  VERSION: '1.12.0',
  DESCRIPTION:
    'Personal finance management PWA for cash flow, multi-account tracking, budgets, and portfolio analytics.',
  DEFAULT_TIMEZONE: 'Asia/Kolkata',
  DEFAULT_LOCALE: 'en-IN',
  SESSION_COOKIE_NAME: 'finflow_session',
  REFRESH_COOKIE_NAME: 'finflow_refresh',
  OAUTH_STATE_COOKIE_NAME: 'oauth_state_nonce',
  FIRST_LOAD_MIN_MS: 420,
  FINANCIAL_DISCLAIMER: 'Educational information, not financial advice.',
} as const;

export const AUTH_CONFIG = {
  ACCESS_TOKEN_TTL_SECONDS: 60 * 60, // 1 hour
  REFRESH_TOKEN_TTL_SECONDS: 60 * 60 * 24 * 7, // 7 days
  REMEMBER_ME_TTL_SECONDS: 60 * 60 * 24 * 30, // 30 days
  VERIFY_TOKEN_TTL_MS: 24 * 60 * 60 * 1000, // 24 hours
  RESET_TOKEN_TTL_MS: 30 * 60 * 1000, // 30 minutes
  LOGIN_MAX_ATTEMPTS: 5,
  LOGIN_LOCKOUT_MS: 15 * 60 * 1000, // 15 minutes
  BCRYPT_ROUNDS: 12,
} as const;

export const PAGINATION_DEFAULTS = {
  PAGE: 1,
  LIMIT: 20,
  MAX_LIMIT: 100,
} as const;

export const THEME_STORAGE_KEY = 'finflow-theme';
export const CURRENCY_STORAGE_KEY = 'finflow-currency';
