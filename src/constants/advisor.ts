import { ROUTES } from './routes';

export const ADVISOR_DISCLAIMER = 'Educational information, not financial advice.';

export const AI_PROVIDER_NAMES = ['gemini', 'grok', 'nvidia'] as const;
export type AiProviderName = (typeof AI_PROVIDER_NAMES)[number];

export const AI_PROVIDER_MODELS: Record<AiProviderName, string> = {
  gemini: 'gemini-4-hydrogen',
  grok: 'grok-2-latest',
  nvidia: 'meta/llama-3.1-70b-instruct',
};

export const AI_SERVICE_LIMITS = {
  MAX_GEMINI_KEYS: 6,
  GEMINI_COOLDOWN_SECONDS: 120,
  RESPONSE_CACHE_TTL_SECONDS: 300,
  MONTHLY_CALL_SOFT_LIMIT: 250,
  MAX_CONVERSATION_HISTORY_MESSAGES: 12,
  MAX_USER_MESSAGE_LENGTH: 1500,
  MAX_SIMULATION_YEARS: 40,
} as const;

export const INSIGHT_CATEGORIES = [
  'overspending',
  'subscription_creep',
  'unused_cash',
  'high_interest_debt',
  'emergency_fund_gap',
  'savings_rate',
  'investment_concentration',
  'health_score',
] as const;
export type InsightCategory = (typeof INSIGHT_CATEGORIES)[number];

export const INSIGHT_SEVERITIES = ['positive', 'info', 'warning', 'critical'] as const;
export type InsightSeverity = (typeof INSIGHT_SEVERITIES)[number];

export const INSIGHT_CATEGORY_META: Record<
  InsightCategory,
  { label: string; defaultHref: string; defaultActionLabel: string }
> = {
  overspending: {
    label: 'Overspending Alert',
    defaultHref: ROUTES.BUDGETS,
    defaultActionLabel: 'Review Budgets',
  },
  subscription_creep: {
    label: 'Subscription Creep',
    defaultHref: `${ROUTES.EXPENSES}?tab=subscriptions`,
    defaultActionLabel: 'Audit Subscriptions',
  },
  unused_cash: {
    label: 'Idle Cash Opportunity',
    defaultHref: ROUTES.INVESTMENTS,
    defaultActionLabel: 'Explore Portfolio',
  },
  high_interest_debt: {
    label: 'High-Interest Debt',
    defaultHref: ROUTES.LOANS,
    defaultActionLabel: 'Inspect Loans',
  },
  emergency_fund_gap: {
    label: 'Emergency Fund Gap',
    defaultHref: `${ROUTES.AI_ADVISOR}?tab=goals`,
    defaultActionLabel: 'Create Emergency Goal',
  },
  savings_rate: {
    label: 'Savings Rate',
    defaultHref: ROUTES.EXPENSES,
    defaultActionLabel: 'Analyze Expenses',
  },
  investment_concentration: {
    label: 'Concentration Risk',
    defaultHref: ROUTES.INVESTMENTS,
    defaultActionLabel: 'Rebalance Allocation',
  },
  health_score: {
    label: 'Financial Health',
    defaultHref: ROUTES.DASHBOARD,
    defaultActionLabel: 'View Command Center',
  },
};

export const GOAL_STATUSES = ['active', 'completed', 'paused'] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

export const SIMULATOR_SCENARIOS = [
  'sip_wealth',
  'lump_sum',
  'loan_prepay',
  'savings_boost',
  'emergency_runway',
] as const;
export type SimulatorScenario = (typeof SIMULATOR_SCENARIOS)[number];

export const SIMULATOR_SCENARIO_META: Record<
  SimulatorScenario,
  { label: string; description: string }
> = {
  sip_wealth: {
    label: 'Monthly SIP Compounding',
    description: 'Project long-term corpus from recurring monthly investments with optional annual step-up.',
  },
  lump_sum: {
    label: 'Lump-Sum Deployment',
    description: 'Model deploying idle cash into an expected return band over your target horizon.',
  },
  loan_prepay: {
    label: 'Loan Prepayment Savings',
    description: 'Estimate interest saved and months shaved off by adding extra monthly principal payments.',
  },
  savings_boost: {
    label: 'Monthly Savings Boost',
    description: 'See how trimming discretionary expenses accelerates net savings and emergency reserves.',
  },
  emergency_runway: {
    label: 'Emergency Runway Planner',
    description: 'Calculate months to reach a 6-month liquid reserve based on current cash and monthly savings.',
  },
};

export const ALLOWED_DEEP_LINK_PREFIXES: readonly string[] = [
  ROUTES.DASHBOARD,
  ROUTES.EXPENSES,
  ROUTES.INCOME,
  ROUTES.TRANSACTIONS,
  ROUTES.ACCOUNTS,
  ROUTES.CATEGORIES,
  ROUTES.BUDGETS,
  ROUTES.GROUPS,
  ROUTES.LOANS,
  ROUTES.INVESTMENTS,
  ROUTES.REPORTS,
  ROUTES.AI_ADVISOR,
  ROUTES.SETTINGS,
];

export const ADVISOR_SUGGESTED_CHIPS: Record<string, readonly string[]> = {
  [ROUTES.DASHBOARD]: [
    'How can I improve my financial health score this month?',
    'Where am I leaking the most cash right now?',
    'Is my emergency fund strong enough for 6 months?',
    'How should I prioritize debt vs. investing with my current surplus?',
  ],
  [ROUTES.EXPENSES]: [
    'Which expense category grew fastest and what budget should I set?',
    'Are my recurring subscriptions creeping up too high?',
    'How much can I save by trimming my top discretionary category by 15%?',
  ],
  [ROUTES.BUDGETS]: [
    'Which budgets are at risk of crossing 100% this month?',
    'Suggest realistic monthly budget caps based on my income.',
  ],
  [ROUTES.INVESTMENTS]: [
    'Is my portfolio overly concentrated in one asset or holding?',
    'How much monthly SIP would help reach my goals faster?',
    'Review my idle cash versus my current invested allocation.',
  ],
  [ROUTES.LOANS]: [
    'Which loan should I prepay first to minimize interest cost?',
    'How does my debt load affect my savings rate?',
  ],
  [ROUTES.AI_ADVISOR]: [
    'Give me a 30-day cash flow action plan from my numbers.',
    'Review my subscriptions, budgets, and emergency fund gap.',
    'What is the single highest-impact financial move I can make this week?',
    'Check my investment concentration and debt exposure.',
  ],
};
