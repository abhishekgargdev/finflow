import { APP_CONFIG } from '@/constants/app';
import { CACHE_KEYS } from '@/constants/cache';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import { GETTING_STARTED_ITEMS, ONBOARDING_TOTAL_STEPS } from '@/constants/onboarding';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { connectToDatabase, withTransaction } from '@/lib/mongoose';
import { cacheDelete } from '@/lib/redis';
import { AccountModel } from '@/modules/accounts/model';
import { GoalModel } from '@/modules/advisor/model';
import { CategoryModel } from '@/modules/categories/model';
import { BudgetModel, ExpenseModel } from '@/modules/expenses/model';
import { IncomeModel } from '@/modules/income/model';
import { HoldingModel } from '@/modules/investments/model';
import { LoanModel } from '@/modules/loans/model';
import { UserSettingsModel } from '@/modules/settings/model';
import {
  calculateBudgetSplit,
  computeChecklistProgress,
  computeOnboardingProgress,
  mergeCompletedSteps,
} from './calculations';
import { onboardingRepository, type DemoCounts } from './repository';
import type {
  ChecklistItemDTO,
  DemoActionResultDTO,
  OnboardingStateDTO,
  UpdateOnboardingInput,
} from './schema';

function sumDemoCounts(counts: DemoCounts): number {
  return (
    counts.accounts +
    counts.categories +
    counts.incomes +
    counts.expenses +
    counts.budgets +
    counts.goals +
    counts.loans +
    counts.holdings
  );
}

async function invalidateUserCaches(userId: string): Promise<void> {
  const now = new Date();
  const monthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  await Promise.all([
    cacheDelete(CACHE_KEYS.DASHBOARD_SUMMARY(userId)),
    cacheDelete(CACHE_KEYS.ACCOUNT_BALANCES(userId)),
    cacheDelete(CACHE_KEYS.INCOME_SUMMARY(userId, monthKey)),
    cacheDelete(CACHE_KEYS.EXPENSE_SUMMARY(userId, monthKey)),
    cacheDelete(CACHE_KEYS.BUDGETS_OVERVIEW(userId, monthKey)),
    cacheDelete(CACHE_KEYS.CATEGORY_TREE(userId, monthKey)),
    cacheDelete(CACHE_KEYS.LOANS_SUMMARY(userId)),
    cacheDelete(CACHE_KEYS.LOANS_PEOPLE(userId)),
    cacheDelete(CACHE_KEYS.INVESTMENTS_PORTFOLIO(userId)),
  ]);
}

function buildChecklistItems(signals: {
  accountsCount: number;
  expensesCount: number;
  budgetsCount: number;
  goalsCount: number;
  aiConversationsCount: number;
  customChartsCount: number;
  googleConnected: boolean;
}): ChecklistItemDTO[] {
  const statusMap: Record<ChecklistItemDTO['id'], boolean> = {
    add_account: signals.accountsCount > 0,
    add_expense: signals.expensesCount > 0,
    set_budget: signals.budgetsCount > 0,
    add_goal: signals.goalsCount > 0,
    try_ai_advisor: signals.aiConversationsCount > 0,
    create_custom_chart: signals.customChartsCount > 0,
    connect_google_sheets: signals.googleConnected,
  };

  return GETTING_STARTED_ITEMS.map((item) => ({
    id: item.id,
    title: item.title,
    description: item.description,
    href: item.href,
    actionLabel: item.actionLabel,
    completed: statusMap[item.id],
  }));
}

export class OnboardingService {
  /**
   * Returns complete onboarding wizard state, existing user data summary (for safe re-onboarding),
   * live Getting-Started checklist progress, and Demo Mode counts.
   */
  async getState(userId: string): Promise<OnboardingStateDTO> {
    const [user, signals, existingAccounts, existingCategoryNames, demoCounts] = await Promise.all([
      onboardingRepository.findUserById(userId),
      onboardingRepository.getChecklistSignals(userId),
      onboardingRepository.getExistingAccounts(userId),
      onboardingRepository.getExistingCategoryNames(userId),
      onboardingRepository.getDemoCounts(userId),
    ]);

    if (!user) {
      throw new NotFoundError('User');
    }

    const step = user.onboarding?.step ?? 1;
    const completedSteps = mergeCompletedSteps(user.onboarding?.completedSteps ?? []);
    const completedAt = user.onboarding?.completedAt
      ? new Date(user.onboarding.completedAt).toISOString()
      : null;

    const checklistItems = buildChecklistItems(signals);
    const checklistProgress = computeChecklistProgress(checklistItems);
    const totalDemo = sumDemoCounts(demoCounts);

    return {
      onboarding: {
        step,
        completedSteps,
        completedAt,
        skippedAt: user.onboarding?.skippedAt
          ? new Date(user.onboarding.skippedAt).toISOString()
          : null,
        budgetStyle: user.onboarding?.budgetStyle ?? null,
        monthlyIncomeMinor: user.onboarding?.monthlyIncomeMinor ?? null,
        tourCompletedAt: user.onboarding?.tourCompletedAt
          ? new Date(user.onboarding.tourCompletedAt).toISOString()
          : null,
        tourDismissedAt: user.onboarding?.tourDismissedAt
          ? new Date(user.onboarding.tourDismissedAt).toISOString()
          : null,
        checklistDismissedAt: user.onboarding?.checklistDismissedAt
          ? new Date(user.onboarding.checklistDismissedAt).toISOString()
          : null,
        progressPercent: computeOnboardingProgress(step, completedSteps, completedAt),
      },
      profile: {
        name: user.name,
        email: user.email,
        currency: user.currency ?? DEFAULT_CURRENCY,
        timezone: user.timezone ?? APP_CONFIG.DEFAULT_TIMEZONE,
        emailVerified: Boolean(user.emailVerified),
      },
      existingData: {
        accountsCount: signals.accountsCount,
        categoriesCount: signals.categoriesCount,
        budgetsCount: signals.budgetsCount,
        goalsCount: signals.goalsCount,
        expensesCount: signals.expensesCount,
        existingAccounts: existingAccounts.map((acc) => ({
          id: String(acc._id),
          name: acc.name,
          type: acc.type,
          currentBalance: acc.currentBalance,
          currency: acc.currency,
          isDemo: Boolean(acc.isDemo),
        })),
        existingCategoryNames,
      },
      checklist: {
        items: checklistItems,
        ...checklistProgress,
      },
      demo: {
        hasDemoData: totalDemo > 0,
        totalRecords: totalDemo,
        counts: demoCounts,
      },
    };
  }

  /**
   * Persists onboarding step progress and applies non-destructive step payloads.
   * Re-onboarding safe: never overwrites or deletes existing accounts, categories, budgets, or goals.
   */
  async updateOnboarding(
    userId: string,
    input: UpdateOnboardingInput,
  ): Promise<OnboardingStateDTO> {
    await connectToDatabase();
    const user = await onboardingRepository.findUserById(userId);
    if (!user) {
      throw new NotFoundError('User');
    }

    const currency = (input.welcome?.currency ?? user.currency ?? DEFAULT_CURRENCY) as CurrencyCode;
    const timezone = input.welcome?.timezone ?? user.timezone ?? APP_CONFIG.DEFAULT_TIMEZONE;

    // Step 1: Currency & timezone sync into User + UserSettings
    if (input.welcome) {
      await UserSettingsModel.findOneAndUpdate(
        { userId, deletedAt: null },
        {
          $set: {
            'preferences.currency': currency,
            'preferences.timezone': timezone,
          },
          $setOnInsert: { userId },
        },
        { upsert: true },
      );
    }

    // Step 2: Add starter accounts without overwriting existing accounts of the same name
    if (input.accounts && input.accounts.length > 0) {
      const existing = await AccountModel.find({ userId, deletedAt: null })
        .select('name sortOrder')
        .lean<{ name: string; sortOrder: number }[]>();
      const existingNames = new Set(existing.map((a) => a.name.trim().toLowerCase()));
      let nextOrder = existing.length;

      const toInsert = input.accounts
        .filter((acc) => !existingNames.has(acc.name.trim().toLowerCase()))
        .map((acc, idx) => ({
          userId,
          name: acc.name.trim(),
          type: acc.type,
          bankName: acc.bankName?.trim() || null,
          last4: null,
          currency,
          openingBalance: acc.openingBalanceMinor,
          currentBalance: acc.openingBalanceMinor,
          color: acc.color ?? 'sky',
          icon: acc.icon ?? 'landmark',
          isDefault: existing.length === 0 && idx === 0,
          isArchived: false,
          sortOrder: nextOrder++,
          creditLimit: acc.type === 'credit_card' ? (acc.creditLimitMinor ?? null) : null,
          billingDay: null,
          dueDay: null,
          isDemo: false,
          deletedAt: null,
        }));

      if (toInsert.length > 0) {
        await AccountModel.insertMany(toInsert);
      }
    }

    // Step 3: Add selected categories safely without overwriting existing categories
    if (input.categories && input.categories.length > 0) {
      const existingCats = await CategoryModel.find({ userId, deletedAt: null })
        .select('type normalizedName sortOrder')
        .lean<{ type: string; normalizedName: string; sortOrder: number }[]>();
      const existingKeys = new Set(
        existingCats.map((c) => `${c.type}:${c.normalizedName.toLowerCase()}`),
      );
      let sortOrder = existingCats.length;

      const newCategories = input.categories
        .filter((cat) => {
          const normalized = cat.name.trim().toLowerCase();
          const key = `${cat.type}:${normalized}`;
          if (existingKeys.has(key)) return false;
          existingKeys.add(key);
          return true;
        })
        .map((cat) => ({
          userId,
          name: cat.name.trim(),
          normalizedName: cat.name.trim().toLowerCase(),
          type: cat.type,
          icon: cat.icon,
          color: cat.color,
          parentId: null,
          budget: null,
          isDefault: false,
          isArchived: false,
          sortOrder: sortOrder++,
          isDemo: false,
          deletedAt: null,
        }));

      if (newCategories.length > 0) {
        await CategoryModel.insertMany(newCategories, { ordered: false }).catch(() => {
          // Ignore duplicate key races on concurrent step saves
        });
      }
    }

    // Step 4: Monthly income & budget style (non-destructive: only adds missing overall monthly budget)
    if (input.budget && input.budget.monthlyIncomeMinor > 0) {
      const split = calculateBudgetSplit(
        input.budget.monthlyIncomeMinor,
        input.budget.budgetStyle,
        {
          needsPct: input.budget.customNeedsPct,
          wantsPct: input.budget.customWantsPct,
          savingsPct: input.budget.customSavingsPct,
        },
      );

      if (split.overallSpendingCapMinor > 0) {
        const existingOverallBudget = await BudgetModel.findOne({
          userId,
          categoryId: null,
          period: 'monthly',
          deletedAt: null,
        })
          .select('_id')
          .lean();

        if (!existingOverallBudget) {
          await BudgetModel.create({
            userId,
            categoryId: null,
            period: 'monthly',
            amount: split.overallSpendingCapMinor,
            alertThreshold: 80,
            isDemo: false,
            deletedAt: null,
          });
        }
      }

      // Optionally record initial monthly income entry into default account inside a transaction
      if (input.budget.recordInitialIncome) {
        const existingIncomeCount = await IncomeModel.countDocuments({ userId, deletedAt: null });
        if (existingIncomeCount === 0) {
          const [primaryAccount, salaryCat] = await Promise.all([
            AccountModel.findOne({ userId, deletedAt: null, isArchived: false })
              .sort({ isDefault: -1, sortOrder: 1 })
              .lean(),
            CategoryModel.findOne({
              userId,
              type: 'income',
              deletedAt: null,
            })
              .sort({ sortOrder: 1 })
              .lean(),
          ]);

          if (primaryAccount && salaryCat) {
            await withTransaction(async (session) => {
              await IncomeModel.create(
                [
                  {
                    userId,
                    accountId: String(primaryAccount._id),
                    categoryId: String(salaryCat._id),
                    amount: input.budget!.monthlyIncomeMinor,
                    currency,
                    date: new Date(),
                    title: 'Monthly Income',
                    notes: 'Added during FinFlow onboarding setup',
                    tags: ['onboarding'],
                    attachments: [],
                    isRecurring: false,
                    recurrenceRule: null,
                    recurrenceParentId: null,
                    recurrenceOccurrenceKey: null,
                    status: 'received',
                    isDemo: false,
                    deletedAt: null,
                  },
                ],
                { session },
              );

              await AccountModel.updateOne(
                { _id: primaryAccount._id, userId, deletedAt: null },
                { $inc: { currentBalance: input.budget!.monthlyIncomeMinor } },
                { session },
              );
            });
          }
        }
      }
    }

    // Step 5: First savings goal (skip if same goal name already exists)
    if (input.goal) {
      const deadlineDate = new Date(input.goal.deadline);
      if (Number.isNaN(deadlineDate.getTime())) {
        throw new ValidationError('Invalid goal target date');
      }

      const existingGoals = await GoalModel.find({ userId, deletedAt: null })
        .select('name')
        .lean<{ name: string }[]>();
      const exists = existingGoals.some(
        (g) => g.name.trim().toLowerCase() === input.goal!.name.trim().toLowerCase(),
      );

      if (!exists) {
        await GoalModel.create({
          userId,
          name: input.goal.name.trim(),
          targetMinor: input.goal.targetMinor,
          currentMinor: Math.min(input.goal.currentMinor, input.goal.targetMinor),
          currency,
          deadline: deadlineDate,
          linkedAccountId: null,
          monthlyContributionMinor: input.goal.monthlyContributionMinor,
          status: 'active',
          notes: input.goal.notes?.trim() || null,
          aiPlan: null,
          isDemo: false,
          deletedAt: null,
        });
      }
    }

    // Step 6: Notification preferences
    if (input.notifications) {
      const notifPatch: Record<string, boolean> = {};
      if (typeof input.notifications.budgetAlertsEmail === 'boolean') {
        notifPatch['notifications.channels.budgetAlerts.email'] =
          input.notifications.budgetAlertsEmail;
      }
      if (typeof input.notifications.billRemindersEmail === 'boolean') {
        notifPatch['notifications.channels.billReminders.email'] =
          input.notifications.billRemindersEmail;
      }
      if (typeof input.notifications.weeklyReportEmail === 'boolean') {
        notifPatch['notifications.channels.weeklyReport.email'] =
          input.notifications.weeklyReportEmail;
      }
      if (typeof input.notifications.pushEnabled === 'boolean') {
        notifPatch['notifications.channels.budgetAlerts.push'] = input.notifications.pushEnabled;
        notifPatch['notifications.channels.billReminders.push'] = input.notifications.pushEnabled;
      }

      if (Object.keys(notifPatch).length > 0) {
        await UserSettingsModel.findOneAndUpdate(
          { userId, deletedAt: null },
          { $set: notifPatch, $setOnInsert: { userId } },
          { upsert: true },
        );
      }
    }

    // Compute updated user.onboarding state
    const existingSteps = user.onboarding?.completedSteps ?? [];
    const nextCompletedSteps = input.reset
      ? []
      : mergeCompletedSteps(
          existingSteps,
          input.completedStep ?? (input.complete ? ONBOARDING_TOTAL_STEPS : undefined),
        );

    const onboardingPatch: Record<string, unknown> = {
      completedSteps: nextCompletedSteps,
    };

    if (input.reset) {
      onboardingPatch.step = 1;
      onboardingPatch.completedAt = null;
      onboardingPatch.skippedAt = null;
    } else {
      if (typeof input.step === 'number') {
        onboardingPatch.step = input.step;
      }
      if (input.skip) {
        onboardingPatch.skippedAt = new Date();
      }
      if (input.complete) {
        onboardingPatch.step = ONBOARDING_TOTAL_STEPS;
        onboardingPatch.completedAt = new Date();
        onboardingPatch.skippedAt = null;
      }
    }

    if (input.budget) {
      onboardingPatch.budgetStyle = input.budget.budgetStyle;
      onboardingPatch.monthlyIncomeMinor = input.budget.monthlyIncomeMinor;
    }

    if (input.tourCompleted) {
      onboardingPatch.tourCompletedAt = new Date();
    }
    if (input.tourDismissed) {
      onboardingPatch.tourDismissedAt = new Date();
    }
    if (input.replayTour) {
      onboardingPatch.tourCompletedAt = null;
      onboardingPatch.tourDismissedAt = null;
    }
    if (typeof input.checklistDismissed === 'boolean') {
      onboardingPatch.checklistDismissedAt = input.checklistDismissed ? new Date() : null;
    }

    await onboardingRepository.updateUserOnboarding(userId, {
      onboarding: onboardingPatch,
      ...(input.welcome ? { currency, timezone } : {}),
    });

    await invalidateUserCaches(userId);
    return this.getState(userId);
  }

  /**
   * Soft-deletes ONLY isDemo: true records belonging to this user inside a transaction,
   * preserving every real user-created record untouched.
   */
  async clearDemoData(userId: string): Promise<DemoActionResultDTO> {
    await connectToDatabase();
    const beforeCounts = await onboardingRepository.getDemoCounts(userId);
    const beforeTotal = sumDemoCounts(beforeCounts);

    if (beforeTotal === 0) {
      return {
        loaded: false,
        totalRecords: 0,
        counts: beforeCounts,
        message: 'No sample demo records were found in your workspace.',
      };
    }

    const now = new Date();
    const filter = { userId, isDemo: true, deletedAt: null };

    await withTransaction(async (session) => {
      await Promise.all([
        ExpenseModel.updateMany(filter, { $set: { deletedAt: now } }).session(session ?? null),
        IncomeModel.updateMany(filter, { $set: { deletedAt: now } }).session(session ?? null),
        BudgetModel.updateMany(filter, { $set: { deletedAt: now } }).session(session ?? null),
        GoalModel.updateMany(filter, { $set: { deletedAt: now } }).session(session ?? null),
        LoanModel.updateMany(filter, { $set: { deletedAt: now } }).session(session ?? null),
        HoldingModel.updateMany(filter, { $set: { deletedAt: now } }).session(session ?? null),
        AccountModel.updateMany(filter, { $set: { deletedAt: now } }).session(session ?? null),
        CategoryModel.updateMany(filter, { $set: { deletedAt: now } }).session(session ?? null),
      ]);
    });

    await invalidateUserCaches(userId);

    return {
      loaded: false,
      totalRecords: beforeTotal,
      counts: beforeCounts,
      message: `Removed ${beforeTotal} demo records cleanly. Your real financial records remain untouched.`,
    };
  }
}

export const onboardingService = new OnboardingService();
