import { z } from 'zod';
import type { CurrencyCode } from '@/constants/currencies';
import {
  DASHBOARD_LIMITS,
  DASHBOARD_RANGES,
  DASHBOARD_WIDGET_IDS,
  type DashboardRange,
  type DashboardWidgetId,
} from '@/constants/dashboard';
import type { AccountType } from '@/constants/accounts';
import type { BudgetAlertLevel } from '@/constants/expenses';

const isoDateStringSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid ISO date string');

export const dashboardQuerySchema = z
  .object({
    range: z.enum(DASHBOARD_RANGES).optional().default('this_month'),
    from: isoDateStringSchema.optional(),
    to: isoDateStringSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.range === 'custom') {
      if (!data.from || !data.to) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Custom date range requires both "from" and "to" dates',
          path: ['from'],
        });
        return;
      }
      const fromMs = Date.parse(data.from);
      const toMs = Date.parse(data.to);
      if (fromMs > toMs) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: '"from" date must be before or equal to "to" date',
          path: ['from'],
        });
      }
      const maxSpanMs = 366 * 24 * 60 * 60 * 1000 * 3;
      if (toMs - fromMs > maxSpanMs) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Custom range cannot exceed 3 years',
          path: ['to'],
        });
      }
    }
  });

export const updateDashboardPreferencesSchema = z.object({
  order: z
    .array(z.enum(DASHBOARD_WIDGET_IDS))
    .min(1)
    .max(DASHBOARD_WIDGET_IDS.length)
    .refine((items) => new Set(items).size === items.length, 'Widget IDs must be unique'),
  hidden: z
    .array(z.enum(DASHBOARD_WIDGET_IDS))
    .max(DASHBOARD_WIDGET_IDS.length)
    .refine((items) => new Set(items).size === items.length, 'Hidden widget IDs must be unique'),
});

export const dashboardAdvisorQuestionSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, 'Enter a question for FinFlow AI Advisor')
    .max(DASHBOARD_LIMITS.MAX_ADVISOR_QUESTION_CHARS, 'Question is too long'),
  range: z.enum(DASHBOARD_RANGES).optional().default('this_month'),
  from: isoDateStringSchema.optional(),
  to: isoDateStringSchema.optional(),
});

export type DashboardQueryInput = z.infer<typeof dashboardQuerySchema>;
export type UpdateDashboardPreferencesInput = z.infer<typeof updateDashboardPreferencesSchema>;
export type DashboardAdvisorQuestionInput = z.infer<typeof dashboardAdvisorQuestionSchema>;

export interface DashboardKpiMetricDTO {
  value: number;
  previousValue: number;
  deltaPercent: number | null;
}

export interface DashboardKpiSummaryDTO {
  netWorth: DashboardKpiMetricDTO;
  totalBalance: DashboardKpiMetricDTO;
  income: DashboardKpiMetricDTO;
  expenses: DashboardKpiMetricDTO;
  savings: DashboardKpiMetricDTO;
  savingsRate: {
    value: number;
    previousValue: number;
    deltaPoints: number | null;
  };
}

export interface IncomeExpensePointDTO {
  key: string;
  label: string;
  incomeMinor: number;
  expenseMinor: number;
  netSavingsMinor: number;
}

export interface CategorySpendSliceDTO {
  categoryId: string;
  name: string;
  color: string;
  totalMinor: number;
  count: number;
  sharePercent: number;
}

export interface CashFlowWaterfallStepDTO {
  id: string;
  label: string;
  kind: 'income' | 'expense' | 'net';
  amountMinor: number;
  rangeStartMinor: number;
  rangeEndMinor: number;
}

export interface HeatmapDayDTO {
  dateKey: string; // YYYY-MM-DD
  totalMinor: number;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface WeekdayPatternPointDTO {
  dayIndex: number; // 0 = Mon .. 6 = Sun
  label: string;
  totalMinor: number;
  averageMinor: number;
  count: number;
}

export interface DashboardBudgetRingDTO {
  id: string;
  categoryId: string | null;
  label: string;
  limitMinor: number;
  spentMinor: number;
  remainingMinor: number;
  overBudgetMinor: number;
  percentUsed: number;
  alertThreshold: number;
  status: BudgetAlertLevel;
}

export interface DashboardAccountCardDTO {
  id: string;
  name: string;
  type: AccountType;
  bankName: string | null;
  maskedLast4: string | null;
  currency: CurrencyCode;
  currentBalance: number;
  color: string;
  creditLimit: number | null;
  utilizationPercent: number | null;
}

export interface NetWorthTrendPointDTO {
  monthKey: string;
  label: string;
  netWorthMinor: number;
}

export interface InvestmentMoverDTO {
  symbol: string;
  name: string;
  pnlMinor: number;
  pnlPercent: number;
}

export interface InvestmentAllocationSliceDTO {
  assetType: string;
  label: string;
  valueMinor: number;
  sharePercent: number;
  color: string;
}

export interface InvestmentsSnapshotDTO {
  holdingsCount: number;
  investedMinor: number;
  currentValueMinor: number;
  totalPnlMinor: number;
  totalPnlPercent: number;
  topGainer: InvestmentMoverDTO | null;
  topLoser: InvestmentMoverDTO | null;
  allocation: InvestmentAllocationSliceDTO[];
}

export interface OverdueLendingItemDTO {
  id: string;
  counterparty: string;
  direction: 'lent' | 'borrowed';
  remainingMinor: number;
  dueDate: string;
  daysOverdue: number;
}

export interface LendingSnapshotDTO {
  willReceiveMinor: number;
  youOweMinor: number;
  activeCount: number;
  overdueCount: number;
  overdueItems: OverdueLendingItemDTO[];
}

export interface GroupExpensesSnapshotDTO {
  youOweMinor: number;
  owedToYouMinor: number;
  netBalanceMinor: number;
  unsettledCount: number;
  groupCount: number;
}

export interface UpcomingBillItemDTO {
  id: string;
  title: string;
  kind: 'recurring_bill' | 'emi' | 'credit_card_due';
  amountMinor: number;
  dueDate: string;
  daysUntilDue: number;
  accountName: string | null;
  subtitle: string;
}

export interface RecentTransactionItemDTO {
  id: string;
  kind: 'income' | 'expense' | 'transfer';
  title: string;
  subtitle: string;
  categoryName: string;
  accountName: string;
  amountMinor: number;
  currency: CurrencyCode;
  date: string;
}

export interface DashboardInsightItemDTO {
  id: string;
  tone: 'positive' | 'warning' | 'neutral';
  title: string;
  detail: string;
}

export interface DashboardAiInsightsDTO {
  insights: DashboardInsightItemDTO[];
  recommendedAction: {
    title: string;
    description: string;
    href: string;
    ctaLabel: string;
  };
  disclaimer: string;
}

export interface HealthScoreFactorDTO {
  id: string;
  label: string;
  score: number;
  maxScore: number;
  status: 'strong' | 'moderate' | 'needs_attention';
  detail: string;
}

export interface FinancialHealthScoreDTO {
  score: number; // 0..100
  band: 'Excellent' | 'Healthy' | 'Fair' | 'Needs Focus';
  factors: HealthScoreFactorDTO[];
}

export interface DashboardPreferencesDTO {
  order: DashboardWidgetId[];
  hidden: DashboardWidgetId[];
}

export interface DashboardOverviewResponse {
  generatedAt: string;
  cached: boolean;
  user: {
    name: string;
    currency: CurrencyCode;
    timezone: string;
  };
  period: {
    range: DashboardRange;
    label: string;
    from: string;
    to: string;
    previousFrom: string;
    previousTo: string;
    comparisonLabel: string;
  };
  preferences: DashboardPreferencesDTO;
  kpis: DashboardKpiSummaryDTO;
  incomeVsExpense: {
    monthly: IncomeExpensePointDTO[];
    daily: IncomeExpensePointDTO[];
  };
  expenseByCategory: {
    totalMinor: number;
    items: CategorySpendSliceDTO[];
  };
  cashFlow: {
    waterfall: CashFlowWaterfallStepDTO[];
    netSavingsSeries: IncomeExpensePointDTO[];
  };
  spendingPatterns: {
    heatmap: HeatmapDayDTO[];
    maxDailyMinor: number;
    weekdays: WeekdayPatternPointDTO[];
    peakWeekday: string | null;
  };
  budgets: {
    monthKey: string;
    totalBudgetedMinor: number;
    totalSpentMinor: number;
    overBudgetCount: number;
    warningCount: number;
    items: DashboardBudgetRingDTO[];
  };
  accountsOverview: {
    totalNetWorthMinor: number;
    liquidBalanceMinor: number;
    creditDebtMinor: number;
    accounts: DashboardAccountCardDTO[];
    netWorthTrend: NetWorthTrendPointDTO[];
  };
  investments: InvestmentsSnapshotDTO;
  lending: LendingSnapshotDTO;
  groupExpenses: GroupExpensesSnapshotDTO;
  upcoming: {
    windowDays: number;
    totalDueMinor: number;
    items: UpcomingBillItemDTO[];
  };
  recentTransactions: RecentTransactionItemDTO[];
  aiInsights: DashboardAiInsightsDTO;
  healthScore: FinancialHealthScoreDTO;
}

export interface DashboardAdvisorAnswerDTO {
  answer: string;
  bulletPoints: string[];
  disclaimer: string;
  provider: 'gemini' | 'grok' | 'nvidia';
}
