import { z } from 'zod';
import { ACCOUNT_TYPES } from '@/constants/accounts';
import { CATEGORY_COLOR_KEYS, CATEGORY_ICON_KEYS } from '@/constants/categories';
import { SUPPORTED_CURRENCY_CODES } from '@/constants/currencies';
import {
  ONBOARDING_BUDGET_STYLES,
  ONBOARDING_TOTAL_STEPS,
  type GettingStartedItemId,
  type OnboardingBudgetStyle,
} from '@/constants/onboarding';

export const onboardingStarterAccountSchema = z.object({
  name: z.string().trim().min(1, 'Account name is required').max(60),
  type: z.enum(ACCOUNT_TYPES),
  bankName: z.string().trim().max(60).optional().default(''),
  openingBalanceMinor: z.number().int('Balance must be integer minor units').min(-100_000_000_000).max(100_000_000_000),
  creditLimitMinor: z.number().int().min(0).max(100_000_000_000).nullable().optional(),
  icon: z.enum(CATEGORY_ICON_KEYS).optional(),
  color: z.enum(CATEGORY_COLOR_KEYS).optional(),
});

export const onboardingCategorySelectionSchema = z.object({
  name: z.string().trim().min(1).max(48),
  type: z.enum(['income', 'expense']),
  icon: z.enum(CATEGORY_ICON_KEYS).default('folder'),
  color: z.enum(CATEGORY_COLOR_KEYS).default('sky'),
});

export const onboardingBudgetSetupSchema = z.object({
  monthlyIncomeMinor: z.number().int().min(0).max(100_000_000_000),
  budgetStyle: z.enum(ONBOARDING_BUDGET_STYLES),
  customNeedsPct: z.number().int().min(0).max(100).optional(),
  customWantsPct: z.number().int().min(0).max(100).optional(),
  customSavingsPct: z.number().int().min(0).max(100).optional(),
  recordInitialIncome: z.boolean().optional().default(false),
});

export const onboardingGoalSetupSchema = z.object({
  name: z.string().trim().min(2, 'Goal name must be at least 2 characters').max(80),
  targetMinor: z.number().int().min(100, 'Target amount must be greater than zero').max(100_000_000_000),
  currentMinor: z.number().int().min(0).max(100_000_000_000).default(0),
  monthlyContributionMinor: z.number().int().min(0).max(100_000_000_000).default(0),
  deadline: z.string().trim().min(8).max(40),
  notes: z.string().trim().max(300).optional().default(''),
});

export const onboardingNotificationsSetupSchema = z.object({
  budgetAlertsEmail: z.boolean().optional(),
  billRemindersEmail: z.boolean().optional(),
  weeklyReportEmail: z.boolean().optional(),
  pushEnabled: z.boolean().optional(),
});

export const updateOnboardingSchema = z.object({
  step: z.number().int().min(1).max(ONBOARDING_TOTAL_STEPS).optional(),
  completedStep: z.number().int().min(1).max(ONBOARDING_TOTAL_STEPS).optional(),
  skip: z.boolean().optional(),
  complete: z.boolean().optional(),
  reset: z.boolean().optional(),
  tourCompleted: z.boolean().optional(),
  tourDismissed: z.boolean().optional(),
  replayTour: z.boolean().optional(),
  checklistDismissed: z.boolean().optional(),
  // Step 1: Welcome & locale
  welcome: z
    .object({
      currency: z.enum(SUPPORTED_CURRENCY_CODES),
      timezone: z.string().trim().min(2).max(64),
    })
    .optional(),
  // Step 2: Accounts
  accounts: z.array(onboardingStarterAccountSchema).max(10).optional(),
  // Step 3: Categories
  categories: z.array(onboardingCategorySelectionSchema).max(30).optional(),
  // Step 4: Monthly income & budget style
  budget: onboardingBudgetSetupSchema.optional(),
  // Step 5: First savings goal
  goal: onboardingGoalSetupSchema.optional(),
  // Step 6: Notifications
  notifications: onboardingNotificationsSetupSchema.optional(),
});

export type UpdateOnboardingInput = z.infer<typeof updateOnboardingSchema>;
export type OnboardingStarterAccountInput = z.infer<typeof onboardingStarterAccountSchema>;
export type OnboardingCategorySelectionInput = z.infer<typeof onboardingCategorySelectionSchema>;
export type OnboardingBudgetSetupInput = z.infer<typeof onboardingBudgetSetupSchema>;
export type OnboardingGoalSetupInput = z.infer<typeof onboardingGoalSetupSchema>;

export interface ChecklistItemDTO {
  id: GettingStartedItemId;
  title: string;
  description: string;
  href: string;
  actionLabel: string;
  completed: boolean;
}

export interface OnboardingStateDTO {
  onboarding: {
    step: number;
    completedSteps: number[];
    completedAt: string | null;
    skippedAt: string | null;
    budgetStyle: OnboardingBudgetStyle | null;
    monthlyIncomeMinor: number | null;
    tourCompletedAt: string | null;
    tourDismissedAt: string | null;
    checklistDismissedAt: string | null;
    progressPercent: number;
  };
  profile: {
    name: string;
    email: string;
    currency: string;
    timezone: string;
    emailVerified: boolean;
  };
  existingData: {
    accountsCount: number;
    categoriesCount: number;
    budgetsCount: number;
    goalsCount: number;
    expensesCount: number;
    existingAccounts: {
      id: string;
      name: string;
      type: string;
      currentBalance: number;
      currency: string;
      isDemo: boolean;
    }[];
    existingCategoryNames: string[];
  };
  checklist: {
    items: ChecklistItemDTO[];
    completedCount: number;
    totalCount: number;
    percent: number;
    isComplete: boolean;
  };
  demo: {
    hasDemoData: boolean;
    totalRecords: number;
    counts: {
      accounts: number;
      categories: number;
      incomes: number;
      expenses: number;
      budgets: number;
      goals: number;
      loans: number;
      holdings: number;
    };
  };
}

export interface DemoActionResultDTO {
  loaded: boolean;
  alreadyLoaded?: boolean;
  totalRecords: number;
  counts: {
    accounts: number;
    categories: number;
    incomes: number;
    expenses: number;
    budgets: number;
    goals: number;
    loans: number;
    holdings: number;
  };
  message: string;
}
