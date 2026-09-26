import { APP_CONFIG } from '@/constants/app';
import { CACHE_KEYS } from '@/constants/cache';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import {
  GETTING_STARTED_ITEMS,
  ONBOARDING_TOTAL_STEPS,
} from '@/constants/onboarding';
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
    const [user, signals, existingAccounts, existingCategoryNames, demoCounts] =
      await Promise.all([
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
      const split = calculateBudgetSplit(input.budget.monthlyIncomeMinor, input.budget.budgetStyle, {
        needsPct: input.budget.customNeedsPct,
        wantsPct: input.budget.customWantsPct,
        savingsPct: input.budget.customSavingsPct,
      });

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
   * Loads clearly labelled sample data (flagged isDemo: true) inside a MongoDB transaction.
   * Idempotent and strictly additive—never overwrites existing user records.
   */
  async loadDemoData(userId: string): Promise<DemoActionResultDTO> {
    await connectToDatabase();
    const user = await onboardingRepository.findUserById(userId);
    if (!user) {
      throw new NotFoundError('User');
    }

    const existingDemo = await onboardingRepository.getDemoCounts(userId);
    const existingTotal = sumDemoCounts(existingDemo);
    if (existingTotal > 0) {
      return {
        loaded: true,
        alreadyLoaded: true,
        totalRecords: existingTotal,
        counts: existingDemo,
        message: 'Sample demo data is already active in your workspace.',
      };
    }

    const currency = (user.currency ?? DEFAULT_CURRENCY) as CurrencyCode;
    const now = new Date();
    const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    const daysAhead = (days: number) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    await withTransaction(async (session) => {
      // 1. Create clearly labelled [Demo] accounts
      const existingAccCount = await AccountModel.countDocuments({ userId, deletedAt: null }).session(
        session,
      );

      const demoAccounts = await AccountModel.create(
        [
          {
            userId,
            name: '[Demo] HDFC Salary Bank',
            type: 'bank',
            bankName: 'HDFC Bank',
            last4: '4821',
            currency,
            openingBalance: 14500000,
            currentBalance: 18945000,
            color: 'sky',
            icon: 'landmark',
            isDefault: existingAccCount === 0,
            isArchived: false,
            sortOrder: existingAccCount,
            creditLimit: null,
            billingDay: null,
            dueDay: null,
            isDemo: true,
            deletedAt: null,
          },
          {
            userId,
            name: '[Demo] Everyday Cash & UPI',
            type: 'wallet',
            bankName: 'UPI Lite',
            last4: null,
            currency,
            openingBalance: 850000,
            currentBalance: 615000,
            color: 'emerald',
            icon: 'smartphone',
            isDefault: false,
            isArchived: false,
            sortOrder: existingAccCount + 1,
            creditLimit: null,
            billingDay: null,
            dueDay: null,
            isDemo: true,
            deletedAt: null,
          },
          {
            userId,
            name: '[Demo] Regalia Credit Card',
            type: 'credit_card',
            bankName: 'HDFC Bank',
            last4: '9014',
            currency,
            openingBalance: 0,
            currentBalance: -1840000,
            color: 'amber',
            icon: 'credit-card',
            isDefault: false,
            isArchived: false,
            sortOrder: existingAccCount + 2,
            creditLimit: 25000000,
            billingDay: 15,
            dueDay: 5,
            isDemo: true,
            deletedAt: null,
          },
        ],
        { session },
      );

      const bankId = String(demoAccounts[0]._id);
      const walletId = String(demoAccounts[1]._id);
      const cardId = String(demoAccounts[2]._id);

      // 2. Ensure required categories exist (reuse existing non-demo ones, create missing as isDemo: true)
      const neededCategories = [
        { name: 'Salary', type: 'income' as const, icon: 'briefcase' as const, color: 'emerald' as const },
        { name: 'Freelance', type: 'income' as const, icon: 'laptop' as const, color: 'sky' as const },
        { name: 'Rent & Housing', type: 'expense' as const, icon: 'home' as const, color: 'sky' as const },
        { name: 'Groceries', type: 'expense' as const, icon: 'shopping-cart' as const, color: 'emerald' as const },
        { name: 'Food & Dining', type: 'expense' as const, icon: 'utensils' as const, color: 'orange' as const },
        { name: 'Utilities & Bills', type: 'expense' as const, icon: 'zap' as const, color: 'amber' as const },
        { name: 'Subscriptions', type: 'expense' as const, icon: 'tv' as const, color: 'violet' as const },
      ];

      const catIdMap = new Map<string, string>();
      for (const spec of neededCategories) {
        const normalizedName = spec.name.toLowerCase();
        const existingCat = await CategoryModel.findOne({
          userId,
          type: spec.type,
          normalizedName,
          deletedAt: null,
        }).session(session);

        if (existingCat) {
          catIdMap.set(`${spec.type}:${normalizedName}`, String(existingCat._id));
        } else {
          const [created] = await CategoryModel.create(
            [
              {
                userId,
                name: spec.name,
                normalizedName,
                type: spec.type,
                icon: spec.icon,
                color: spec.color,
                parentId: null,
                budget: null,
                isDefault: false,
                isArchived: false,
                sortOrder: 50,
                isDemo: true,
                deletedAt: null,
              },
            ],
            { session },
          );
          catIdMap.set(`${spec.type}:${normalizedName}`, String(created._id));
        }
      }

      const salaryCatId = catIdMap.get('income:salary')!;
      const freelanceCatId = catIdMap.get('income:freelance')!;
      const rentCatId = catIdMap.get('expense:rent & housing')!;
      const groceriesCatId = catIdMap.get('expense:groceries')!;
      const diningCatId = catIdMap.get('expense:food & dining')!;
      const billsCatId = catIdMap.get('expense:utilities & bills')!;
      const subsCatId = catIdMap.get('expense:subscriptions')!;

      // 3. Create labelled Demo Incomes
      await IncomeModel.create(
        [
          {
            userId,
            accountId: bankId,
            categoryId: salaryCatId,
            amount: 11500000, // 1,15,000.00
            currency,
            date: daysAgo(12),
            title: '[Demo] Monthly Salary',
            notes: 'Sample salary entry generated by Demo Mode',
            tags: ['demo', 'salary'],
            attachments: [],
            isRecurring: false,
            recurrenceRule: null,
            recurrenceParentId: null,
            recurrenceOccurrenceKey: null,
            status: 'received',
            isDemo: true,
            deletedAt: null,
          },
          {
            userId,
            accountId: bankId,
            categoryId: freelanceCatId,
            amount: 2200000, // 22,000.00
            currency,
            date: daysAgo(5),
            title: '[Demo] UI Design Retainer',
            notes: 'Sample freelance payout generated by Demo Mode',
            tags: ['demo', 'freelance'],
            attachments: [],
            isRecurring: false,
            recurrenceRule: null,
            recurrenceParentId: null,
            recurrenceOccurrenceKey: null,
            status: 'received',
            isDemo: true,
            deletedAt: null,
          },
        ],
        { session },
      );

      // 4. Create labelled Demo Expenses
      await ExpenseModel.create(
        [
          {
            userId,
            accountId: bankId,
            categoryId: rentCatId,
            subCategoryId: null,
            amount: 2800000,
            currency,
            date: daysAgo(10),
            merchant: '[Demo] Apartment Rent',
            normalizedMerchant: 'demo apartment rent',
            notes: 'Sample monthly housing rent',
            tags: ['demo', 'housing'],
            paymentMethod: 'net_banking',
            attachments: [],
            isRecurring: false,
            recurrenceRule: null,
            recurrenceParentId: null,
            recurrenceOccurrenceKey: null,
            isSplit: false,
            groupExpenseId: null,
            isDemo: true,
            deletedAt: null,
          },
          {
            userId,
            accountId: walletId,
            categoryId: groceriesCatId,
            subCategoryId: null,
            amount: 465000,
            currency,
            date: daysAgo(6),
            merchant: '[Demo] FreshMart Groceries',
            normalizedMerchant: 'demo freshmart groceries',
            notes: 'Sample weekly groceries',
            tags: ['demo', 'essentials'],
            paymentMethod: 'upi',
            attachments: [],
            isRecurring: false,
            recurrenceRule: null,
            recurrenceParentId: null,
            recurrenceOccurrenceKey: null,
            isSplit: false,
            groupExpenseId: null,
            isDemo: true,
            deletedAt: null,
          },
          {
            userId,
            accountId: cardId,
            categoryId: diningCatId,
            subCategoryId: null,
            amount: 240000,
            currency,
            date: daysAgo(3),
            merchant: '[Demo] Courtyard Bistro',
            normalizedMerchant: 'demo courtyard bistro',
            notes: 'Sample weekend dinner',
            tags: ['demo', 'dining'],
            paymentMethod: 'credit_card',
            attachments: [],
            isRecurring: false,
            recurrenceRule: null,
            recurrenceParentId: null,
            recurrenceOccurrenceKey: null,
            isSplit: false,
            groupExpenseId: null,
            isDemo: true,
            deletedAt: null,
          },
          {
            userId,
            accountId: bankId,
            categoryId: billsCatId,
            subCategoryId: null,
            amount: 315000,
            currency,
            date: daysAgo(4),
            merchant: '[Demo] Fiber Broadband & Power',
            normalizedMerchant: 'demo fiber broadband power',
            notes: 'Sample utility bill',
            tags: ['demo', 'utilities'],
            paymentMethod: 'upi',
            attachments: [],
            isRecurring: false,
            recurrenceRule: null,
            recurrenceParentId: null,
            recurrenceOccurrenceKey: null,
            isSplit: false,
            groupExpenseId: null,
            isDemo: true,
            deletedAt: null,
          },
          {
            userId,
            accountId: cardId,
            categoryId: subsCatId,
            subCategoryId: null,
            amount: 119900,
            currency,
            date: daysAgo(1),
            merchant: '[Demo] Cloud & Streaming Bundle',
            normalizedMerchant: 'demo cloud streaming bundle',
            notes: 'Sample recurring subscription',
            tags: ['demo', 'subscription'],
            paymentMethod: 'credit_card',
            attachments: [],
            isRecurring: false,
            recurrenceRule: null,
            recurrenceParentId: null,
            recurrenceOccurrenceKey: null,
            isSplit: false,
            groupExpenseId: null,
            isDemo: true,
            deletedAt: null,
          },
        ],
        { session },
      );

      // 5. Create Demo Budgets only for categories that do not already have an active monthly budget
      const budgetSpecs: Array<{ categoryId: string | null; amount: number }> = [
        { categoryId: null, amount: 7500000 },
        { categoryId: groceriesCatId, amount: 1200000 },
        { categoryId: diningCatId, amount: 600000 },
      ];
      for (const spec of budgetSpecs) {
        const exists = await BudgetModel.findOne({
          userId,
          categoryId: spec.categoryId,
          period: 'monthly',
          deletedAt: null,
        })
          .select('_id')
          .session(session);
        if (!exists) {
          await BudgetModel.create(
            [
              {
                userId,
                categoryId: spec.categoryId,
                period: 'monthly',
                amount: spec.amount,
                alertThreshold: 80,
                isDemo: true,
                deletedAt: null,
              },
            ],
            { session },
          );
        }
      }

      // 6. Create Demo Savings Goal
      await GoalModel.create(
        [
          {
            userId,
            name: '[Demo] 6-Month Emergency Fund',
            targetMinor: 30000000,
            currentMinor: 12500000,
            currency,
            deadline: daysAhead(240),
            linkedAccountId: bankId,
            monthlyContributionMinor: 2500000,
            status: 'active',
            notes: 'Sample savings goal created by Demo Mode',
            aiPlan: null,
            isDemo: true,
            deletedAt: null,
          },
        ],
        { session },
      );

      // 7. Create Demo Loan record
      await LoanModel.create(
        [
          {
            userId,
            direction: 'lent',
            counterparty: {
              name: '[Demo] Rohan Kapoor',
              normalizedName: 'demo rohan kapoor',
              phone: null,
              email: null,
            },
            principal: 1500000,
            currency,
            interestType: 'none',
            interestRate: 0,
            startDate: daysAgo(18),
            dueDate: daysAhead(30),
            status: 'active',
            emi: null,
            notes: 'Sample personal loan tracked in Demo Mode',
            attachments: [],
            notifyCounterpartyOnOverdue: false,
            lastOverdueNotifiedAt: null,
            isDemo: true,
            deletedAt: null,
          },
        ],
        { session },
      );

      // 8. Create Demo Investment Holding
      await HoldingModel.create(
        [
          {
            userId,
            assetType: 'etf',
            symbol: 'NIFTYBEES',
            name: '[Demo] Nippon India ETF Nifty 50 BeES',
            exchange: 'NSE',
            quantity: 120,
            avgBuyPrice: 24500, // 245.00
            currency,
            accountId: bankId,
            notes: 'Sample ETF holding created by Demo Mode',
            fixedReturn: null,
            sip: null,
            lossAlertThresholdPercent: 10,
            autoPostIncome: false,
            lastLossAlertAt: null,
            lastSipRemindedAt: null,
            isDemo: true,
            deletedAt: null,
          },
        ],
        { session },
      );
    });

    await invalidateUserCaches(userId);
    const counts = await onboardingRepository.getDemoCounts(userId);
    const totalRecords = sumDemoCounts(counts);

    return {
      loaded: true,
      alreadyLoaded: false,
      totalRecords,
      counts,
      message: `Loaded ${totalRecords} clearly labelled sample records. Remove them anytime in one click from Settings → Data.`,
    };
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
        ExpenseModel.updateMany(filter, { $set: { deletedAt: now } }).session(session),
        IncomeModel.updateMany(filter, { $set: { deletedAt: now } }).session(session),
        BudgetModel.updateMany(filter, { $set: { deletedAt: now } }).session(session),
        GoalModel.updateMany(filter, { $set: { deletedAt: now } }).session(session),
        LoanModel.updateMany(filter, { $set: { deletedAt: now } }).session(session),
        HoldingModel.updateMany(filter, { $set: { deletedAt: now } }).session(session),
        AccountModel.updateMany(filter, { $set: { deletedAt: now } }).session(session),
        CategoryModel.updateMany(filter, { $set: { deletedAt: now } }).session(session),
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
