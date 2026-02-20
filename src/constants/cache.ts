export const CACHE_KEYS = {
  DASHBOARD_SUMMARY: (userId: string) => `finflow:dashboard:summary:${userId}`,
  DASHBOARD_VERSION: (userId: string) => `finflow:dashboard:ver:${userId}`,
  DASHBOARD_OVERVIEW: (userId: string, version: number, rangeKey: string) =>
    `finflow:dashboard:v${version}:${userId}:${rangeKey}`,
  INCOME_SUMMARY: (userId: string, monthKey: string) =>
    `finflow:income:summary:${userId}:${monthKey}`,
  EXPENSE_SUMMARY: (userId: string, monthKey: string) =>
    `finflow:expenses:summary:${userId}:${monthKey}`,
  BUDGETS_OVERVIEW: (userId: string, monthKey: string) =>
    `finflow:budgets:overview:${userId}:${monthKey}`,
  MERCHANT_CATEGORY: (userId: string, normalizedMerchant: string) =>
    `finflow:expenses:merchant-cat:${userId}:${normalizedMerchant}`,
  ACCOUNT_BALANCES: (userId: string) => `finflow:accounts:balances:${userId}`,
  ACCOUNT_DETAIL: (userId: string, accountId: string) =>
    `finflow:accounts:detail:${userId}:${accountId}`,
  CATEGORY_TREE: (userId: string, monthKey: string) =>
    `finflow:categories:tree:${userId}:${monthKey}`,
  TAGS_LIST: (userId: string) => `finflow:tags:list:${userId}`,
  GROUPS_LIST: (userId: string) => `finflow:groups:list:${userId}`,
  GROUP_BALANCES: (groupId: string) => `finflow:groups:balances:${groupId}`,
  LOANS_SUMMARY: (userId: string) => `finflow:loans:summary:${userId}`,
  LOANS_PEOPLE: (userId: string) => `finflow:loans:people:${userId}`,
  INVESTMENTS_PORTFOLIO: (userId: string) => `finflow:investments:portfolio:${userId}`,
  MARKET_QUOTE: (assetType: string, symbol: string, currency: string) =>
    `finflow:market:quote:${assetType}:${symbol.toUpperCase()}:${currency.toUpperCase()}`,
  MARKET_HISTORY: (assetType: string, symbol: string, range: string) =>
    `finflow:market:history:${assetType}:${symbol.toUpperCase()}:${range.toUpperCase()}`,
  MARKET_AMFI_ALL: () => 'finflow:market:amfi:nav-all',
  MARKET_NEWS: (queryKey: string) => `finflow:market:news:${queryKey}`,
  FX_RATES: (base: string) => `finflow:fx:rates:${base.toUpperCase()}`,
  FX_RATE_BY_DATE: (base: string, quote: string, dateKey: string) =>
    `finflow:fx:rate:${base.toUpperCase()}:${quote.toUpperCase()}:${dateKey}`,
  USER_ACTIVE_WORKSPACE: (userId: string) => `finflow:workspace:active:${userId}`,
  WORKSPACE_DETAIL: (workspaceId: string) => `finflow:workspace:detail:${workspaceId}`,
  IDEMPOTENCY_RESPONSE: (scopeKey: string, idempotencyKey: string) =>
    `finflow:idempotency:${scopeKey}:${idempotencyKey}`,
  JOB_LOCK: (jobName: string) => `finflow:job:lock:${jobName}`,
  FEATURE_FLAGS_ALL: () => 'finflow:feature-flags:all',
  AI_GEMINI_CURSOR: () => 'finflow:ai:gemini:cursor',
  AI_GEMINI_COOLDOWN: (keyIndex: number) => `finflow:ai:gemini:cooldown:${keyIndex}`,
  AI_USER_MONTHLY_USAGE: (userId: string, monthKey: string) =>
    `finflow:ai:usage:${userId}:${monthKey}`,
  AI_RESPONSE_CACHE: (contextHash: string) => `finflow:ai:cache:${contextHash}`,
  AI_INSIGHTS_LIST: (userId: string) => `finflow:ai:insights:${userId}`,
  NOTIFICATIONS_UNREAD_COUNT: (userId: string) => `finflow:notifications:unread:${userId}`,
  BILLS_SUMMARY: (userId: string) => `finflow:bills:summary:${userId}`,
  CALENDAR_RANGE: (userId: string, from: string, to: string) =>
    `finflow:calendar:${userId}:${from}:${to}`,
  REPORT_DATA: (userId: string, version: number, reportHash: string) =>
    `finflow:reports:v${version}:${userId}:${reportHash}`,
  NET_WORTH_SUMMARY: (userId: string, version: number) =>
    `finflow:networth:v${version}:${userId}:summary`,
  NET_WORTH_HISTORY: (userId: string, version: number, range: string) =>
    `finflow:networth:v${version}:${userId}:history:${range}`,
  INSIGHTS_SOURCE_VERSION: (userId: string, source: string) =>
    `finflow:insights:srcver:${userId}:${source}`,
  INSIGHTS_QUERY_RESULT: (userId: string, sourceVersion: number, queryHash: string) =>
    `finflow:insights:q:v${sourceVersion}:${userId}:${queryHash}`,
  MEDIA_USAGE: (scopeKey: string) => `finflow:media:usage:${scopeKey}`,
} as const;

export const CACHE_TTL_SECONDS = {
  DASHBOARD_SUMMARY: 60,
  INCOME_SUMMARY: 60,
  EXPENSE_SUMMARY: 60,
  BUDGETS_OVERVIEW: 60,
  MERCHANT_CATEGORY: 60 * 60 * 24 * 14, // 14 days
  ACCOUNT_BALANCES: 60,
  ACCOUNT_DETAIL: 60,
  CATEGORY_TREE: 120,
  TAGS_LIST: 180,
  GROUPS_LIST: 60,
  GROUP_BALANCES: 60,
  LOANS_SUMMARY: 60,
  LOANS_PEOPLE: 60,
  INVESTMENTS_PORTFOLIO: 60,
  MARKET_QUOTE_LIVE: 60, // 60s for stocks, ETFs, crypto
  MARKET_QUOTE_METALS: 300, // 5m for gold & silver
  MARKET_QUOTE_MF: 60 * 60 * 6, // 6h for mutual fund NAV
  MARKET_HISTORY: 60 * 15, // 15m for chart series
  MARKET_NEWS: 60 * 30, // 30m for market news headlines
  FX_RATES: 3600,
  FX_RATE_BY_DATE: 60 * 60 * 24 * 7, // 7 days for historical daily rates
  WORKSPACE_DETAIL: 300,
  IDEMPOTENCY_RESPONSE: 60 * 60 * 24, // 24 hours
  JOB_LOCK: 60 * 10, // 10 minutes
  FEATURE_FLAGS: 60,
  AI_RESPONSE_CACHE: 300,
  AI_INSIGHTS_LIST: 120,
  AI_USAGE_COUNTER: 60 * 60 * 24 * 40, // 40 days
  NOTIFICATIONS_UNREAD: 30,
  BILLS_SUMMARY: 60,
  CALENDAR_RANGE: 45,
  REPORT_DATA: 180,
  NET_WORTH_SUMMARY: 60,
  NET_WORTH_HISTORY: 120,
  INSIGHTS_QUERY_RESULT: 120,
  MEDIA_USAGE: 60,
} as const;

export const RATE_LIMIT_CONFIG = {
  AUTH_STRICT: {
    prefix: 'finflow:rl:auth',
    requests: 5,
    windowSeconds: 60,
  },
  LOGIN_ATTEMPT: {
    prefix: 'finflow:rl:login',
    requests: 5,
    windowSeconds: 15 * 60,
  },
  API_NORMAL: {
    prefix: 'finflow:rl:api',
    requests: 60,
    windowSeconds: 60,
  },
  INSIGHTS_QUERY: {
    prefix: 'finflow:rl:insights-query',
    requests: 45,
    windowSeconds: 60,
  },
  AI_STRICT: {
    prefix: 'finflow:rl:ai',
    requests: 10,
    windowSeconds: 60,
  },
  CONTACT_HOURLY: {
    prefix: 'finflow:rl:contact',
    requests: 3,
    windowSeconds: 60 * 60,
  },
  NEWSLETTER_HOURLY: {
    prefix: 'finflow:rl:newsletter',
    requests: 5,
    windowSeconds: 60 * 60,
  },
  FEEDBACK_HOURLY: {
    prefix: 'finflow:rl:feedback',
    requests: 10,
    windowSeconds: 60 * 60,
  },
} as const;

export type RateLimitPresetName = keyof typeof RATE_LIMIT_CONFIG;
