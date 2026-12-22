import type { ClientSession } from 'mongoose';
import { getEnv } from '@/config/env';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@/constants/cache';
import { CURRENCIES, DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import { PAYMENT_METHODS, type PaymentMethod } from '@/constants/expenses';
import { ROUTES } from '@/constants/routes';
import { AiSchemaType, generateStructuredJson, stripPiiForAi } from '@/lib/ai';
import { buildBudgetAlertTemplate } from '@/lib/email';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { formatMoney, toMinor } from '@/lib/money';
import { withTransaction } from '@/lib/mongoose';
import { cacheDelete, cacheGet, cacheSet } from '@/lib/redis';
import type { StoredReceiptResult } from '@/lib/storage';
import { accountRepository } from '@/modules/accounts/repository';
import { auditService } from '@/modules/activity/service';
import { UserModel } from '@/modules/auth/model';
import { categoryRepository } from '@/modules/categories/repository';
import {
  buildTopCategoryShares,
  computeDailyAverageMinor,
  computeExpenseBalanceDeltas,
  evaluateBudgetProgress,
  normalizeMerchantKey,
  normalizeToMonthlyMinor,
  resolveExpenseSummaryWindows,
} from '@/modules/expenses/calculations';
import type {
  BudgetDocument,
  ExpenseDocument,
  ExpenseRecurrenceRuleRecord,
} from '@/modules/expenses/model';
import { budgetRepository, expenseRepository } from '@/modules/expenses/repository';
import type {
  BudgetAlertEventDTO,
  BudgetsOverviewResponse,
  BudgetWithProgressDTO,
  BulkExpensesInput,
  BulkExpensesResult,
  CategorySuggestionDTO,
  CreateBudgetInput,
  CreateExpenseInput,
  CronRecurringExpenseResult,
  ExpenseDTO,
  ExpenseMutationResult,
  ExpenseSummaryQuery,
  ExpenseSummaryResponse,
  ListBudgetsQuery,
  ListExpensesQuery,
  SmartParsedExpenseDTO,
  SmartParseExpenseInput,
  SubscriptionsOverviewResponse,
  UpdateBudgetInput,
  UpdateExpenseInput,
} from '@/modules/expenses/schema';
import {
  buildRecurrenceOccurrenceKey,
  collectDueOccurrences,
  computeNextRecurrenceDate,
  isDateWithinOneYearAhead,
} from '@/modules/income/calculations';
import { NotificationService } from '@/modules/notifications/service';
import type { PaginationMeta } from '@/types/api';

function toExpenseDTO(doc: ExpenseDocument): ExpenseDTO {
  return {
    id: String(doc._id),
    userId: doc.userId,
    accountId: doc.accountId,
    categoryId: doc.categoryId,
    subCategoryId: doc.subCategoryId ?? null,
    amount: Math.trunc(doc.amount),
    currency: doc.currency,
    date: new Date(doc.date).toISOString(),
    merchant: doc.merchant,
    notes: doc.notes ?? '',
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    paymentMethod: doc.paymentMethod,
    attachments: Array.isArray(doc.attachments) ? doc.attachments : [],
    isRecurring: Boolean(doc.isRecurring),
    recurrenceRule: doc.recurrenceRule
      ? {
          frequency: doc.recurrenceRule.frequency,
          interval: Math.trunc(doc.recurrenceRule.interval),
          startDate: new Date(doc.recurrenceRule.startDate).toISOString(),
          endDate: doc.recurrenceRule.endDate
            ? new Date(doc.recurrenceRule.endDate).toISOString()
            : null,
          nextRunAt: doc.recurrenceRule.nextRunAt
            ? new Date(doc.recurrenceRule.nextRunAt).toISOString()
            : null,
        }
      : null,
    recurrenceParentId: doc.recurrenceParentId ?? null,
    isSplit: Boolean(doc.isSplit),
    groupExpenseId: doc.groupExpenseId ?? null,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

function getMonthKeyFromDate(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function isTransactionUnsupportedError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes('Transaction numbers are only allowed on a replica set') ||
    message.includes('Transaction is not supported')
  );
}

async function runAtomic<T>(work: (session?: ClientSession) => Promise<T>): Promise<T> {
  try {
    return await withTransaction((session) => work(session));
  } catch (error) {
    if (isTransactionUnsupportedError(error)) {
      logger.warn('MongoDB standalone instance detected; executing expense write sequentially');
      return work(undefined);
    }
    throw error;
  }
}

async function invalidateExpenseCaches(
  userId: string,
  accountIds: readonly string[],
  dates: readonly Date[],
): Promise<void> {
  const monthKeys = new Set<string>([getMonthKeyFromDate(new Date())]);
  for (const date of dates) {
    monthKeys.add(getMonthKeyFromDate(date));
  }

  const keys: string[] = [
    CACHE_KEYS.DASHBOARD_SUMMARY(userId),
    CACHE_KEYS.ACCOUNT_BALANCES(userId),
  ];

  for (const accountId of new Set(accountIds)) {
    keys.push(CACHE_KEYS.ACCOUNT_DETAIL(userId, accountId));
  }

  for (const monthKey of monthKeys) {
    keys.push(CACHE_KEYS.EXPENSE_SUMMARY(userId, monthKey));
    keys.push(CACHE_KEYS.BUDGETS_OVERVIEW(userId, monthKey));
    keys.push(CACHE_KEYS.CATEGORY_TREE(userId, monthKey));
  }

  await cacheDelete(...keys);
}

async function cacheMerchantCategoryMapping(
  userId: string,
  merchant: string,
  categoryId: string,
  subCategoryId: string | null,
): Promise<void> {
  const normalized = normalizeMerchantKey(merchant);
  if (normalized.length < 2) return;
  await cacheSet(
    CACHE_KEYS.MERCHANT_CATEGORY(userId, normalized),
    { categoryId, subCategoryId },
    CACHE_TTL_SECONDS.MERCHANT_CATEGORY,
  );
}

async function assertOwnedExpenseReferences(
  userId: string,
  accountId: string,
  categoryId: string,
  subCategoryId: string | null | undefined,
  session?: ClientSession,
): Promise<{ accountCurrency: CurrencyCode; categoryName: string }> {
  const [account, category, subCategory] = await Promise.all([
    accountRepository.findById(userId, accountId, { session }),
    categoryRepository.findById(userId, categoryId, { session }),
    subCategoryId
      ? categoryRepository.findById(userId, subCategoryId, { session })
      : Promise.resolve(null),
  ]);

  if (!account) {
    throw new NotFoundError('Account');
  }
  if (account.isArchived) {
    throw new ValidationError('Cannot record expenses against an archived account');
  }
  if (!category) {
    throw new NotFoundError('Category');
  }
  if (category.type !== 'expense') {
    throw new ValidationError('Selected category must be an expense category');
  }
  if (category.isArchived) {
    throw new ValidationError('Selected category is archived');
  }

  if (subCategoryId) {
    if (!subCategory) {
      throw new NotFoundError('Subcategory');
    }
    if (subCategory.type !== 'expense' || subCategory.parentId !== categoryId) {
      throw new ValidationError('Selected subcategory does not belong to the chosen category');
    }
  }

  return {
    accountCurrency: account.currency,
    categoryName: category.name,
  };
}

function buildRecurrenceRuleRecord(
  isRecurring: boolean,
  ruleInput: CreateExpenseInput['recurrenceRule'],
  entryDate: Date,
): ExpenseRecurrenceRuleRecord | null {
  if (!isRecurring || !ruleInput) return null;

  const startDate = new Date(ruleInput.startDate);
  const endDate = ruleInput.endDate ? new Date(ruleInput.endDate) : null;
  const anchor = startDate.getTime() > entryDate.getTime() ? startDate : entryDate;
  const nextRunAt = computeNextRecurrenceDate(anchor, ruleInput.frequency, ruleInput.interval);

  return {
    frequency: ruleInput.frequency,
    interval: Math.trunc(ruleInput.interval),
    startDate,
    endDate,
    nextRunAt: endDate && nextRunAt.getTime() > endDate.getTime() ? null : nextRunAt,
  };
}

/**
 * Evaluates applicable monthly budgets (overall + category) after an expense write,
 * marks alerts deduplicated per month, and dispatches Nodemailer warnings when SMTP is configured.
 */
async function evaluateAndDispatchBudgetAlerts(
  userId: string,
  categoryId: string,
  expenseDate: Date,
  categoryNameMap: Map<string, string>,
): Promise<BudgetAlertEventDTO[]> {
  const monthKey = getMonthKeyFromDate(expenseDate);
  const currentMonthKey = getMonthKeyFromDate(new Date());
  // Only dispatch live threshold/exceeded alerts for the active current month
  if (monthKey !== currentMonthKey) {
    return [];
  }

  const applicableBudgets = await budgetRepository.findApplicableForCategory(userId, categoryId);
  if (applicableBudgets.length === 0) {
    return [];
  }

  const windows = resolveExpenseSummaryWindows(monthKey);
  const spend = await expenseRepository.aggregateMonthlySpendByCategory(
    userId,
    windows.monthStartUtc,
    windows.monthEndUtc,
  );

  const triggered: BudgetAlertEventDTO[] = [];
  let cachedUser: { name: string; email: string } | null | undefined;
  const appUrl = getEnv().APP_URL;

  for (const budget of applicableBudgets) {
    const spentMinor =
      budget.categoryId === null
        ? spend.overallMinor
        : (spend.byCategory.get(budget.categoryId) ?? 0);

    const evaluation = evaluateBudgetProgress({
      spentMinor,
      limitMinor: budget.amount,
      alertThreshold: budget.alertThreshold,
      monthKey,
      thresholdAlertSentMonth: budget.thresholdAlertSentMonth,
      exceededAlertSentMonth: budget.exceededAlertSentMonth,
    });

    if (!evaluation.alertToFire) continue;

    const label =
      budget.categoryId === null
        ? 'Overall Monthly Budget'
        : (categoryNameMap.get(budget.categoryId) ?? 'Category Budget');

    await budgetRepository.markAlertSent(
      userId,
      String(budget._id),
      evaluation.alertToFire,
      monthKey,
    );

    if (cachedUser === undefined) {
      const userDoc = await UserModel.findOne({ _id: userId, deletedAt: null })
        .select({ name: 1, email: 1 })
        .lean<{ name: string; email: string }>()
        .exec();
      cachedUser = userDoc ?? null;
    }

    const percentRounded = Math.round(evaluation.percentUsed);
    const isExceeded = evaluation.alertToFire === 'exceeded';
    const spentFormatted = formatMoney(evaluation.spentMinor);
    const limitFormatted = formatMoney(Math.trunc(budget.amount));

    let emailSent = false;
    try {
      const template = cachedUser
        ? buildBudgetAlertTemplate({
            userName: cachedUser.name,
            categoryName: label,
            percentUsed: percentRounded,
            dashboardUrl: `${appUrl}${ROUTES.BUDGETS}`,
          })
        : undefined;

      const notifyResult = await NotificationService.notify(userId, {
        type: 'budget_alert',
        severity: isExceeded ? 'critical' : 'warning',
        title: isExceeded
          ? `Budget exceeded: ${label}`
          : `Budget alert: ${label} at ${percentRounded}%`,
        body: `You have spent ${spentFormatted} of your ${limitFormatted} monthly limit for ${label} (${percentRounded}%).`,
        link: ROUTES.BUDGETS,
        dedupeKey: `budget:${String(budget._id)}:${evaluation.alertToFire}:${monthKey}`,
        emailTemplate: template,
        metadata: {
          budgetId: String(budget._id),
          monthKey,
          percentUsed: percentRounded,
        },
      });
      emailSent = notifyResult.delivery.email === 'sent';
    } catch (error) {
      logger.warn(
        'Budget notification dispatch failed; returning in-app alert without blocking save',
        {
          budgetId: String(budget._id),
          error,
        },
      );
    }

    triggered.push({
      budgetId: String(budget._id),
      categoryId: budget.categoryId,
      label,
      level: evaluation.alertToFire,
      percentUsed: evaluation.percentUsed,
      spentMinor: evaluation.spentMinor,
      limitMinor: Math.trunc(budget.amount),
      emailSent,
    });
  }

  return triggered;
}

export const expenseService = {
  async list(
    userId: string,
    query: ListExpensesQuery,
  ): Promise<{ items: ExpenseDTO[]; pagination: PaginationMeta }> {
    const result = await expenseRepository.findFilteredPaginated(userId, query);
    return {
      items: result.items.map(toExpenseDTO),
      pagination: result.pagination,
    };
  },

  async getById(userId: string, id: string): Promise<ExpenseDTO> {
    const doc = await expenseRepository.findById(userId, id);
    if (!doc) {
      throw new NotFoundError('Expense');
    }
    return toExpenseDTO(doc);
  },

  async create(userId: string, input: CreateExpenseInput): Promise<ExpenseMutationResult> {
    const entryDate = new Date(input.date);
    if (!isDateWithinOneYearAhead(entryDate)) {
      throw new ValidationError('Expense date cannot be more than 1 year ahead');
    }

    const normalizedMerchant = normalizeMerchantKey(input.merchant);
    const { created, categoryName } = await runAtomic(async (session) => {
      const { accountCurrency, categoryName: resolvedCatName } = await assertOwnedExpenseReferences(
        userId,
        input.accountId,
        input.categoryId,
        input.subCategoryId,
        session,
      );

      const recurrenceRule = buildRecurrenceRuleRecord(
        Boolean(input.isRecurring),
        input.recurrenceRule,
        entryDate,
      );

      const doc = await expenseRepository.create(
        userId,
        {
          accountId: input.accountId,
          categoryId: input.categoryId,
          subCategoryId: input.subCategoryId ?? null,
          amount: Math.trunc(input.amount),
          currency: input.currency ?? accountCurrency ?? DEFAULT_CURRENCY,
          date: entryDate,
          merchant: input.merchant.trim(),
          normalizedMerchant,
          notes: input.notes ?? '',
          tags: input.tags ?? [],
          paymentMethod: input.paymentMethod ?? 'upi',
          attachments: input.attachments ?? [],
          isRecurring: Boolean(input.isRecurring),
          recurrenceRule,
          recurrenceParentId: null,
          recurrenceOccurrenceKey: null,
          isSplit: Boolean(input.isSplit),
          groupExpenseId: input.groupExpenseId ?? null,
          deletedAt: null,
        } as Partial<ExpenseDocument>,
        session,
      );

      // Subtract expense amount from account balance (increases credit card used limit)
      const deltas = computeExpenseBalanceDeltas(null, {
        accountId: doc.accountId,
        amount: doc.amount,
      });
      for (const [accId, deltaMinor] of deltas.entries()) {
        await accountRepository.incrementBalance(userId, accId, deltaMinor, session);
      }

      return { created: doc, categoryName: resolvedCatName };
    });

    await Promise.all([
      invalidateExpenseCaches(userId, [created.accountId], [entryDate]),
      cacheMerchantCategoryMapping(
        userId,
        created.merchant,
        created.categoryId,
        created.subCategoryId,
      ),
    ]);

    const budgetAlerts = await evaluateAndDispatchBudgetAlerts(
      userId,
      created.categoryId,
      entryDate,
      new Map([[created.categoryId, categoryName]]),
    );

    const expenseDto = toExpenseDTO(created);
    await auditService.record({
      userId,
      entity: 'expense',
      entityId: expenseDto.id,
      entityLabel: expenseDto.merchant,
      action: 'create',
      after: expenseDto as unknown as Record<string, unknown>,
    });

    return {
      expense: expenseDto,
      budgetAlerts,
    };
  },

  async update(
    userId: string,
    id: string,
    input: UpdateExpenseInput,
  ): Promise<ExpenseMutationResult> {
    if (input.restore) {
      return this.restore(userId, id);
    }

    const { beforeDoc, updated, affectedAccounts, affectedDates, categoryName } = await runAtomic(
      async (session) => {
        const existing = await expenseRepository.findById(userId, id, { session });
        if (!existing) {
          throw new NotFoundError('Expense');
        }

        const nextAccountId = input.accountId ?? existing.accountId;
        const nextCategoryId = input.categoryId ?? existing.categoryId;
        const nextSubCategoryId =
          input.subCategoryId !== undefined
            ? input.subCategoryId
            : input.categoryId && input.categoryId !== existing.categoryId
              ? null
              : existing.subCategoryId;
        const nextDate = input.date ? new Date(input.date) : new Date(existing.date);

        if (!isDateWithinOneYearAhead(nextDate)) {
          throw new ValidationError('Expense date cannot be more than 1 year ahead');
        }

        const { accountCurrency, categoryName: resolvedCatName } =
          await assertOwnedExpenseReferences(
            userId,
            nextAccountId,
            nextCategoryId,
            nextSubCategoryId,
            session,
          );

        const nextAmount = input.amount !== undefined ? Math.trunc(input.amount) : existing.amount;
        const nextMerchant =
          input.merchant !== undefined ? input.merchant.trim() : existing.merchant;
        const nextIsRecurring =
          input.isRecurring !== undefined ? input.isRecurring : existing.isRecurring;

        let nextRecurrenceRule = existing.recurrenceRule;
        if (!nextIsRecurring) {
          nextRecurrenceRule = null;
        } else if (input.recurrenceRule) {
          nextRecurrenceRule = buildRecurrenceRuleRecord(true, input.recurrenceRule, nextDate);
        } else if (!existing.recurrenceRule) {
          throw new ValidationError('Recurrence schedule is required when recurring is enabled');
        }

        const doc = await expenseRepository.updateById(
          userId,
          id,
          {
            $set: {
              accountId: nextAccountId,
              categoryId: nextCategoryId,
              subCategoryId: nextSubCategoryId ?? null,
              amount: nextAmount,
              currency: input.currency ?? existing.currency ?? accountCurrency,
              date: nextDate,
              merchant: nextMerchant,
              normalizedMerchant: normalizeMerchantKey(nextMerchant),
              notes: input.notes !== undefined ? input.notes : existing.notes,
              tags: input.tags !== undefined ? input.tags : existing.tags,
              paymentMethod: input.paymentMethod ?? existing.paymentMethod,
              attachments: input.attachments ?? existing.attachments,
              isRecurring: nextIsRecurring,
              recurrenceRule: nextRecurrenceRule,
              isSplit: input.isSplit !== undefined ? input.isSplit : existing.isSplit,
              groupExpenseId:
                input.groupExpenseId !== undefined ? input.groupExpenseId : existing.groupExpenseId,
            },
          },
          session,
        );

        if (!doc) {
          throw new NotFoundError('Expense');
        }

        const deltas = computeExpenseBalanceDeltas(
          { accountId: existing.accountId, amount: existing.amount },
          { accountId: doc.accountId, amount: doc.amount },
        );
        for (const [accId, deltaMinor] of deltas.entries()) {
          await accountRepository.incrementBalance(userId, accId, deltaMinor, session);
        }

        return {
          beforeDoc: existing,
          updated: doc,
          affectedAccounts: [existing.accountId, doc.accountId],
          affectedDates: [new Date(existing.date), nextDate],
          categoryName: resolvedCatName,
        };
      },
    );

    await Promise.all([
      invalidateExpenseCaches(userId, affectedAccounts, affectedDates),
      cacheMerchantCategoryMapping(
        userId,
        updated.merchant,
        updated.categoryId,
        updated.subCategoryId,
      ),
    ]);

    const budgetAlerts = await evaluateAndDispatchBudgetAlerts(
      userId,
      updated.categoryId,
      new Date(updated.date),
      new Map([[updated.categoryId, categoryName]]),
    );

    const updatedDto = toExpenseDTO(updated);
    await auditService.record({
      userId,
      entity: 'expense',
      entityId: updatedDto.id,
      entityLabel: updatedDto.merchant,
      action: 'update',
      before: toExpenseDTO(beforeDoc) as unknown as Record<string, unknown>,
      after: updatedDto as unknown as Record<string, unknown>,
    });

    return {
      expense: updatedDto,
      budgetAlerts,
    };
  },

  async remove(userId: string, id: string): Promise<{ id: string; merchant: string }> {
    const { removed } = await runAtomic(async (session) => {
      const existing = await expenseRepository.findById(userId, id, { session });
      if (!existing) {
        throw new NotFoundError('Expense');
      }

      const deleted = await expenseRepository.softDeleteById(userId, id, session);
      if (!deleted) {
        throw new NotFoundError('Expense');
      }

      // Restore account balance (reduces credit card used limit)
      const deltas = computeExpenseBalanceDeltas(
        { accountId: existing.accountId, amount: existing.amount },
        null,
      );
      for (const [accId, deltaMinor] of deltas.entries()) {
        await accountRepository.incrementBalance(userId, accId, deltaMinor, session);
      }

      return { removed: existing };
    });

    await invalidateExpenseCaches(userId, [removed.accountId], [new Date(removed.date)]);
    await auditService.record({
      userId,
      entity: 'expense',
      entityId: String(removed._id),
      entityLabel: removed.merchant,
      action: 'delete',
      before: toExpenseDTO(removed) as unknown as Record<string, unknown>,
    });
    return { id: String(removed._id), merchant: removed.merchant };
  },

  async restore(userId: string, id: string): Promise<ExpenseMutationResult> {
    const { restored } = await runAtomic(async (session) => {
      const deletedDoc = await expenseRepository.findDeletedById(userId, id, session);
      if (!deletedDoc) {
        throw new NotFoundError('Expense');
      }

      const doc = await expenseRepository.restoreSoftDeleted(userId, id, session);
      if (!doc) {
        throw new NotFoundError('Expense');
      }

      const deltas = computeExpenseBalanceDeltas(null, {
        accountId: doc.accountId,
        amount: doc.amount,
      });
      for (const [accId, deltaMinor] of deltas.entries()) {
        await accountRepository.incrementBalance(userId, accId, deltaMinor, session);
      }

      return { restored: doc };
    });

    await invalidateExpenseCaches(userId, [restored.accountId], [new Date(restored.date)]);
    const restoredDto = toExpenseDTO(restored);
    await auditService.record({
      userId,
      entity: 'expense',
      entityId: restoredDto.id,
      entityLabel: restoredDto.merchant,
      action: 'restore',
      after: restoredDto as unknown as Record<string, unknown>,
    });
    return {
      expense: restoredDto,
      budgetAlerts: [],
    };
  },

  async bulkAction(userId: string, input: BulkExpensesInput): Promise<BulkExpensesResult> {
    if (input.action === 'changeCategory') {
      const category = await categoryRepository.findById(userId, input.categoryId);
      if (!category || category.type !== 'expense' || category.isArchived) {
        throw new ValidationError('Target category must be an active expense category');
      }
      if (input.subCategoryId) {
        const sub = await categoryRepository.findById(userId, input.subCategoryId);
        if (!sub || sub.parentId !== input.categoryId) {
          throw new ValidationError('Target subcategory does not belong to the selected category');
        }
      }

      const existing = await expenseRepository.findByIds(userId, input.ids);
      const affectedCount = await expenseRepository.bulkUpdateCategory(
        userId,
        input.ids,
        input.categoryId,
        input.subCategoryId ?? null,
      );

      await invalidateExpenseCaches(
        userId,
        existing.map((doc) => doc.accountId),
        existing.map((doc) => new Date(doc.date)),
      );

      return {
        action: 'changeCategory',
        affectedCount,
        ids: existing.map((doc) => String(doc._id)),
      };
    }

    const { affectedCount, matchedIds, affectedAccounts, affectedDates } = await runAtomic(
      async (session) => {
        const existing = await expenseRepository.findByIds(userId, input.ids, session);
        if (existing.length === 0) {
          return {
            affectedCount: 0,
            matchedIds: [] as string[],
            affectedAccounts: [] as string[],
            affectedDates: [] as Date[],
          };
        }

        const ids = existing.map((doc) => String(doc._id));
        const count = await expenseRepository.bulkSoftDelete(userId, ids, session);

        const accountRestorations = new Map<string, number>();
        for (const doc of existing) {
          accountRestorations.set(
            doc.accountId,
            (accountRestorations.get(doc.accountId) ?? 0) + Math.abs(Math.trunc(doc.amount)),
          );
        }

        for (const [accId, deltaMinor] of accountRestorations.entries()) {
          if (deltaMinor !== 0) {
            await accountRepository.incrementBalance(userId, accId, deltaMinor, session);
          }
        }

        return {
          affectedCount: count,
          matchedIds: ids,
          affectedAccounts: existing.map((doc) => doc.accountId),
          affectedDates: existing.map((doc) => new Date(doc.date)),
        };
      },
    );

    await invalidateExpenseCaches(userId, affectedAccounts, affectedDates);
    return {
      action: 'delete',
      affectedCount,
      ids: matchedIds,
    };
  },

  async getSummary(
    userId: string,
    query: ExpenseSummaryQuery,
    fallbackCurrency: CurrencyCode = DEFAULT_CURRENCY,
  ): Promise<ExpenseSummaryResponse> {
    const windows = resolveExpenseSummaryWindows(query.month);
    const cacheKey = CACHE_KEYS.EXPENSE_SUMMARY(userId, windows.monthKey);
    const cached = await cacheGet<ExpenseSummaryResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const [aggregated, categories] = await Promise.all([
      expenseRepository.aggregateSummary(userId, windows),
      categoryRepository.findAllForTree(userId, { type: 'expense', includeArchived: true }),
    ]);

    const categoryNameMap = new Map<string, string>(
      categories.map((cat) => [String(cat._id), cat.name]),
    );

    const topCategories = buildTopCategoryShares(
      aggregated.categoryBuckets.map((bucket) => ({
        categoryId: bucket.categoryId,
        categoryName: categoryNameMap.get(bucket.categoryId) ?? 'Uncategorized',
        totalMinor: bucket.totalMinor,
        count: bucket.count,
      })),
      aggregated.monthMinor,
      5,
    );

    const recurringMonthlyMinor = aggregated.recurringTemplates.reduce(
      (sum, item) => sum + normalizeToMonthlyMinor(item.amount, item.frequency, item.interval),
      0,
    );

    const summary: ExpenseSummaryResponse = {
      monthKey: windows.monthKey,
      currency: fallbackCurrency,
      todayMinor: aggregated.todayMinor,
      weekMinor: aggregated.weekMinor,
      monthMinor: aggregated.monthMinor,
      monthCount: aggregated.monthCount,
      dailyAverageMinor: computeDailyAverageMinor(
        aggregated.monthMinor,
        windows.elapsedDaysInMonth,
      ),
      biggestExpense: aggregated.biggestExpense
        ? {
            id: aggregated.biggestExpense.id,
            merchant: aggregated.biggestExpense.merchant,
            amountMinor: aggregated.biggestExpense.amountMinor,
            date: aggregated.biggestExpense.date.toISOString(),
            categoryId: aggregated.biggestExpense.categoryId,
            categoryName:
              categoryNameMap.get(aggregated.biggestExpense.categoryId) ?? 'Uncategorized',
          }
        : null,
      topCategories,
      recurringMonthlyMinor,
      recurringActiveCount: aggregated.recurringTemplates.length,
    };

    await cacheSet(cacheKey, summary, CACHE_TTL_SECONDS.EXPENSE_SUMMARY);
    return summary;
  },

  async listSubscriptions(
    userId: string,
    fallbackCurrency: CurrencyCode = DEFAULT_CURRENCY,
  ): Promise<SubscriptionsOverviewResponse> {
    const templates = await expenseRepository.findRecurringTemplatesForUser(userId);
    const items = templates
      .filter((doc) => Boolean(doc.recurrenceRule))
      .map((doc) => {
        const rule = doc.recurrenceRule!;
        return {
          id: String(doc._id),
          merchant: doc.merchant,
          amountMinor: Math.trunc(doc.amount),
          normalizedMonthlyMinor: normalizeToMonthlyMinor(
            doc.amount,
            rule.frequency,
            rule.interval,
          ),
          currency: doc.currency,
          accountId: doc.accountId,
          categoryId: doc.categoryId,
          paymentMethod: doc.paymentMethod,
          frequency: rule.frequency,
          interval: Math.trunc(rule.interval),
          nextDueDate: rule.nextRunAt ? new Date(rule.nextRunAt).toISOString() : null,
          endDate: rule.endDate ? new Date(rule.endDate).toISOString() : null,
        };
      });

    const monthlyTotalMinor = items.reduce((sum, item) => sum + item.normalizedMonthlyMinor, 0);

    return {
      currency: fallbackCurrency,
      monthlyTotalMinor,
      activeCount: items.length,
      items,
    };
  },

  /**
   * Auto-suggests an expense category from Upstash Redis merchant cache, falling back
   * to the user's historical expense records and hydrating Redis on cache miss.
   */
  async suggestCategoryForMerchant(
    userId: string,
    merchant: string,
  ): Promise<CategorySuggestionDTO> {
    const normalized = normalizeMerchantKey(merchant);
    if (normalized.length < 2) {
      return {
        merchant,
        categoryId: null,
        subCategoryId: null,
        categoryName: null,
        source: 'none',
      };
    }

    const cacheKey = CACHE_KEYS.MERCHANT_CATEGORY(userId, normalized);
    const cached = await cacheGet<{ categoryId: string; subCategoryId: string | null }>(cacheKey);

    if (cached?.categoryId) {
      const cat = await categoryRepository.findById(userId, cached.categoryId);
      if (cat && !cat.isArchived && cat.type === 'expense') {
        return {
          merchant,
          categoryId: String(cat._id),
          subCategoryId: cached.subCategoryId ?? null,
          categoryName: cat.name,
          source: 'redis_cache',
        };
      }
    }

    const fromHistory = await expenseRepository.findMostFrequentCategoryForMerchant(
      userId,
      normalized,
    );

    if (!fromHistory) {
      return {
        merchant,
        categoryId: null,
        subCategoryId: null,
        categoryName: null,
        source: 'none',
      };
    }

    const cat = await categoryRepository.findById(userId, fromHistory.categoryId);
    if (!cat || cat.isArchived || cat.type !== 'expense') {
      return {
        merchant,
        categoryId: null,
        subCategoryId: null,
        categoryName: null,
        source: 'none',
      };
    }

    await cacheSet(
      cacheKey,
      { categoryId: String(cat._id), subCategoryId: fromHistory.subCategoryId },
      CACHE_TTL_SECONDS.MERCHANT_CATEGORY,
    );

    return {
      merchant,
      categoryId: String(cat._id),
      subCategoryId: fromHistory.subCategoryId,
      categoryName: cat.name,
      source: 'history',
    };
  },

  /**
   * Parses natural-language expense entry (e.g. "Swiggy 450 yesterday") through FinFlow's
   * provider-agnostic AI service (Gemini 6-key rotation -> Grok -> NVIDIA NIM) after PII stripping.
   */
  async smartParse(
    userId: string,
    input: SmartParseExpenseInput,
    fallbackCurrency: CurrencyCode = DEFAULT_CURRENCY,
  ): Promise<SmartParsedExpenseDTO> {
    const sanitizedText = stripPiiForAi(input.text);
    const currency = input.currency ?? fallbackCurrency;
    const referenceDate =
      input.referenceDate && /^\d{4}-\d{2}-\d{2}$/.test(input.referenceDate)
        ? input.referenceDate
        : new Date().toISOString().slice(0, 10);

    const categories = await categoryRepository.findAllForTree(userId, {
      type: 'expense',
      includeArchived: false,
    });
    const topLevelCategories = categories.filter((c) => !c.parentId);
    const categoryCatalog = topLevelCategories.map((c) => ({
      id: String(c._id),
      name: c.name,
    }));

    const categoryNamesList =
      categoryCatalog.length > 0
        ? categoryCatalog.map((c) => `${c.name}`).join(', ')
        : 'Food, Groceries, Rent, Transport, Fuel, Bills and Utilities, Shopping, Health, Subscriptions, Other';

    const systemInstruction = [
      'You are an expense extraction parser for a personal finance app.',
      'Extract merchant, major-unit numeric amount, ISO date (YYYY-MM-DD), paymentMethod, categoryName, and optional notes from the user sentence.',
      `Reference "today" date is ${referenceDate}. Resolve relative words like "yesterday", "today", or "last Friday" strictly against ${referenceDate}.`,
      `Allowed categoryName values (pick the closest match): ${categoryNamesList}.`,
      `Allowed paymentMethod values: ${PAYMENT_METHODS.join(', ')}. Default to "upi" if unspecified.`,
      'Never invent an amount if none is present; return 0 when no numeric amount exists in the input.',
      'Return valid JSON only matching the requested schema.',
    ].join('\n');

    const aiResponse = await generateStructuredJson({
      systemInstruction,
      userPrompt: `Currency: ${currency}\nExpense text: "${sanitizedText}"`,
      geminiSchema: {
        type: AiSchemaType.OBJECT,
        properties: {
          merchant: { type: AiSchemaType.STRING },
          amountMajor: { type: AiSchemaType.NUMBER },
          dateIso: { type: AiSchemaType.STRING },
          paymentMethod: { type: AiSchemaType.STRING },
          categoryName: { type: AiSchemaType.STRING },
          notes: { type: AiSchemaType.STRING },
          confidence: { type: AiSchemaType.NUMBER },
        },
        required: ['merchant', 'amountMajor', 'dateIso', 'paymentMethod', 'categoryName'],
      },
    });

    let parsed: {
      merchant?: unknown;
      amountMajor?: unknown;
      dateIso?: unknown;
      paymentMethod?: unknown;
      categoryName?: unknown;
      notes?: unknown;
      confidence?: unknown;
    };

    try {
      const cleaned = aiResponse.text
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      parsed = JSON.parse(cleaned) as typeof parsed;
    } catch {
      throw new ValidationError(
        'AI could not parse that expense sentence. Try e.g. "Swiggy 450 yesterday".',
      );
    }

    const merchant =
      typeof parsed.merchant === 'string' && parsed.merchant.trim().length > 0
        ? parsed.merchant.trim().slice(0, 120)
        : sanitizedText.slice(0, 60);

    const rawMajor =
      typeof parsed.amountMajor === 'number' ? parsed.amountMajor : Number(parsed.amountMajor);
    if (!Number.isFinite(rawMajor) || rawMajor <= 0) {
      throw new ValidationError(
        'Could not detect a positive amount in your text. Include a number such as "Swiggy 450 yesterday".',
      );
    }

    const safeCurrency: CurrencyCode = CURRENCIES[currency] ? currency : DEFAULT_CURRENCY;
    const amountMinor = toMinor(rawMajor, safeCurrency);

    const parsedDate =
      typeof parsed.dateIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.dateIso)
        ? new Date(`${parsed.dateIso}T12:00:00.000Z`)
        : new Date(`${referenceDate}T12:00:00.000Z`);

    const resolvedDate = Number.isNaN(parsedDate.getTime())
      ? new Date(`${referenceDate}T12:00:00.000Z`)
      : parsedDate;

    const paymentMethod: PaymentMethod =
      typeof parsed.paymentMethod === 'string' &&
      (PAYMENT_METHODS as readonly string[]).includes(parsed.paymentMethod.toLowerCase())
        ? (parsed.paymentMethod.toLowerCase() as PaymentMethod)
        : 'upi';

    // First check Redis/historical merchant cache for personalized override, then match AI categoryName
    const historicalSuggestion = await this.suggestCategoryForMerchant(userId, merchant);
    let suggestedCategoryId = historicalSuggestion.categoryId;
    let suggestedCategoryName = historicalSuggestion.categoryName;

    if (!suggestedCategoryId && typeof parsed.categoryName === 'string') {
      const targetName = parsed.categoryName.trim().toLowerCase();
      const matched = categoryCatalog.find(
        (cat) =>
          cat.name.toLowerCase() === targetName ||
          cat.name.toLowerCase().includes(targetName) ||
          targetName.includes(cat.name.toLowerCase()),
      );
      if (matched) {
        suggestedCategoryId = matched.id;
        suggestedCategoryName = matched.name;
      }
    }

    const confidence =
      typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
        ? Math.min(1, Math.max(0, parsed.confidence))
        : 0.85;

    return {
      merchant,
      amountMinor,
      currency: safeCurrency,
      date: resolvedDate.toISOString(),
      paymentMethod,
      suggestedCategoryId,
      suggestedCategoryName,
      notes: typeof parsed.notes === 'string' ? parsed.notes.trim().slice(0, 300) : '',
      confidence,
      provider: aiResponse.provider,
    };
  },

  async uploadReceipt(params: {
    userId: string;
    workspaceId?: string;
    fileName: string;
    mimeType: string;
    bytes: Uint8Array;
  }): Promise<
    StoredReceiptResult & { mediaId: string; publicId: string; thumbnailUrl?: string | null }
  > {
    const { mediaService } = await import('@/modules/media/service');
    const asset = await mediaService.uploadBuffer(
      {
        userId: params.userId,
        workspaceId: params.workspaceId ?? params.userId,
      },
      {
        kind: 'receipt',
        fileName: params.fileName,
        mimeType: params.mimeType,
        buffer: Buffer.from(params.bytes),
      },
    );

    return {
      url: asset.deliveryUrl,
      name: asset.originalName,
      mimeType: asset.mimeType as StoredReceiptResult['mimeType'],
      provider: 'vercel_blob',
      sizeBytes: asset.bytes,
      mediaId: asset.id,
      publicId: asset.publicId,
      thumbnailUrl: asset.thumbnailUrl,
    };
  },

  /**
   * Idempotent cron processor generating due recurring expense occurrences atomically.
   */
  async processRecurringCron(now: Date = new Date()): Promise<CronRecurringExpenseResult> {
    const dueTemplates = await expenseRepository.findDueRecurringTemplates(now);
    let createdOccurrences = 0;
    let skippedDuplicates = 0;

    for (const template of dueTemplates) {
      if (!template.recurrenceRule?.nextRunAt) continue;

      const templateId = String(template._id);
      const { occurrences: dueDates, nextRunAt } = collectDueOccurrences(
        template.recurrenceRule,
        now,
      );

      for (const occurrenceDate of dueDates) {
        const occurrenceKey = buildRecurrenceOccurrenceKey(templateId, occurrenceDate);
        try {
          const outcome = await runAtomic(async (session) => {
            const exists = await expenseRepository.existsByOccurrenceKey(
              template.userId,
              occurrenceKey,
              session,
            );
            if (exists) {
              return 'skipped' as const;
            }

            const created = await expenseRepository.create(
              template.userId,
              {
                accountId: template.accountId,
                categoryId: template.categoryId,
                subCategoryId: template.subCategoryId ?? null,
                amount: Math.trunc(template.amount),
                currency: template.currency,
                date: occurrenceDate,
                merchant: template.merchant,
                normalizedMerchant: template.normalizedMerchant,
                notes: template.notes,
                tags: template.tags ?? [],
                paymentMethod: template.paymentMethod,
                attachments: [],
                isRecurring: false,
                recurrenceRule: null,
                recurrenceParentId: templateId,
                recurrenceOccurrenceKey: occurrenceKey,
                isSplit: Boolean(template.isSplit),
                groupExpenseId: template.groupExpenseId ?? null,
                deletedAt: null,
              } as Partial<ExpenseDocument>,
              session,
            );

            await accountRepository.incrementBalance(
              template.userId,
              created.accountId,
              -Math.abs(Math.trunc(created.amount)),
              session,
            );

            return 'created' as const;
          });

          if (outcome === 'created') {
            createdOccurrences += 1;
            await invalidateExpenseCaches(template.userId, [template.accountId], [occurrenceDate]);
          } else {
            skippedDuplicates += 1;
          }
        } catch (error) {
          const mongoError = error as { code?: number };
          if (mongoError?.code === 11000) {
            skippedDuplicates += 1;
            continue;
          }
          logger.error('Failed generating recurring expense occurrence', {
            templateId,
            occurrenceKey,
            error,
          });
        }
      }

      await expenseRepository.updateRecurrenceNextRun(template.userId, templateId, nextRunAt);
    }

    return {
      processedTemplates: dueTemplates.length,
      createdOccurrences,
      skippedDuplicates,
      evaluatedAt: now.toISOString(),
    };
  },
};

export const budgetService = {
  async listOverview(
    userId: string,
    query: ListBudgetsQuery,
    fallbackCurrency: CurrencyCode = DEFAULT_CURRENCY,
  ): Promise<BudgetsOverviewResponse> {
    const windows = resolveExpenseSummaryWindows(query.month);
    const cacheKey = CACHE_KEYS.BUDGETS_OVERVIEW(userId, windows.monthKey);
    const cached = await cacheGet<BudgetsOverviewResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const [budgets, spend, categories] = await Promise.all([
      budgetRepository.findAllForUser(userId),
      expenseRepository.aggregateMonthlySpendByCategory(
        userId,
        windows.monthStartUtc,
        windows.monthEndUtc,
      ),
      categoryRepository.findAllForTree(userId, { type: 'expense', includeArchived: true }),
    ]);

    const categoryNameMap = new Map<string, string>(
      categories.map((cat) => [String(cat._id), cat.name]),
    );

    const enriched: BudgetWithProgressDTO[] = budgets.map((doc) => {
      const spentMinor =
        doc.categoryId === null ? spend.overallMinor : (spend.byCategory.get(doc.categoryId) ?? 0);

      const evaluation = evaluateBudgetProgress({
        spentMinor,
        limitMinor: doc.amount,
        alertThreshold: doc.alertThreshold,
        monthKey: windows.monthKey,
        thresholdAlertSentMonth: doc.thresholdAlertSentMonth,
        exceededAlertSentMonth: doc.exceededAlertSentMonth,
      });

      return {
        id: String(doc._id),
        userId: doc.userId,
        categoryId: doc.categoryId,
        label:
          doc.categoryId === null
            ? 'Overall Monthly Budget'
            : (categoryNameMap.get(doc.categoryId) ?? 'Category Budget'),
        period: doc.period,
        amount: Math.trunc(doc.amount),
        alertThreshold: Math.trunc(doc.alertThreshold),
        spentMinor: evaluation.spentMinor,
        remainingMinor: evaluation.remainingMinor,
        overBudgetMinor: evaluation.overBudgetMinor,
        percentUsed: evaluation.percentUsed,
        status: evaluation.status,
        monthKey: windows.monthKey,
        createdAt: new Date(doc.createdAt).toISOString(),
        updatedAt: new Date(doc.updatedAt).toISOString(),
      };
    });

    const overallBudget = enriched.find((b) => b.categoryId === null);
    const categoryBudgetsSum = enriched
      .filter((b) => b.categoryId !== null)
      .reduce((sum, b) => sum + b.amount, 0);

    const response: BudgetsOverviewResponse = {
      monthKey: windows.monthKey,
      currency: fallbackCurrency,
      budgets: enriched,
      totalBudgetedMinor: overallBudget ? overallBudget.amount : categoryBudgetsSum,
      totalSpentMinor: spend.overallMinor,
    };

    await cacheSet(cacheKey, response, CACHE_TTL_SECONDS.BUDGETS_OVERVIEW);
    return response;
  },

  async create(userId: string, input: CreateBudgetInput): Promise<BudgetWithProgressDTO> {
    const categoryId = input.categoryId ?? null;

    let label = 'Overall Monthly Budget';
    if (categoryId) {
      const category = await categoryRepository.findById(userId, categoryId);
      if (!category) {
        throw new NotFoundError('Category');
      }
      if (category.type !== 'expense' || category.isArchived) {
        throw new ValidationError('Budget category must be an active expense category');
      }
      label = category.name;
    }

    const existing = await budgetRepository.findByScope(userId, categoryId, input.period);
    if (existing) {
      throw new ConflictError(
        categoryId
          ? `A monthly budget already exists for "${label}". Edit the existing budget instead.`
          : 'An overall monthly budget already exists. Edit it instead.',
      );
    }

    const created = await budgetRepository.create(userId, {
      categoryId,
      period: input.period,
      amount: Math.trunc(input.amount),
      alertThreshold: Math.trunc(input.alertThreshold),
      thresholdAlertSentMonth: null,
      exceededAlertSentMonth: null,
      deletedAt: null,
    } as Partial<BudgetDocument>);

    const windows = resolveExpenseSummaryWindows();
    await cacheDelete(
      CACHE_KEYS.BUDGETS_OVERVIEW(userId, windows.monthKey),
      CACHE_KEYS.DASHBOARD_SUMMARY(userId),
    );

    const spend = await expenseRepository.aggregateMonthlySpendByCategory(
      userId,
      windows.monthStartUtc,
      windows.monthEndUtc,
    );
    const spentMinor =
      categoryId === null ? spend.overallMinor : (spend.byCategory.get(categoryId) ?? 0);
    const evaluation = evaluateBudgetProgress({
      spentMinor,
      limitMinor: created.amount,
      alertThreshold: created.alertThreshold,
      monthKey: windows.monthKey,
      thresholdAlertSentMonth: null,
      exceededAlertSentMonth: null,
    });

    return {
      id: String(created._id),
      userId: created.userId,
      categoryId: created.categoryId,
      label,
      period: created.period,
      amount: Math.trunc(created.amount),
      alertThreshold: Math.trunc(created.alertThreshold),
      spentMinor: evaluation.spentMinor,
      remainingMinor: evaluation.remainingMinor,
      overBudgetMinor: evaluation.overBudgetMinor,
      percentUsed: evaluation.percentUsed,
      status: evaluation.status,
      monthKey: windows.monthKey,
      createdAt: new Date(created.createdAt).toISOString(),
      updatedAt: new Date(created.updatedAt).toISOString(),
    };
  },

  async update(
    userId: string,
    id: string,
    input: UpdateBudgetInput,
  ): Promise<BudgetWithProgressDTO> {
    const existing = await budgetRepository.findById(userId, id);
    if (!existing) {
      throw new NotFoundError('Budget');
    }

    const updated = await budgetRepository.updateById(userId, id, {
      $set: {
        ...(input.amount !== undefined ? { amount: Math.trunc(input.amount) } : {}),
        ...(input.alertThreshold !== undefined
          ? { alertThreshold: Math.trunc(input.alertThreshold) }
          : {}),
      },
    });

    if (!updated) {
      throw new NotFoundError('Budget');
    }

    const windows = resolveExpenseSummaryWindows();
    await cacheDelete(
      CACHE_KEYS.BUDGETS_OVERVIEW(userId, windows.monthKey),
      CACHE_KEYS.DASHBOARD_SUMMARY(userId),
    );

    const [spend, cat] = await Promise.all([
      expenseRepository.aggregateMonthlySpendByCategory(
        userId,
        windows.monthStartUtc,
        windows.monthEndUtc,
      ),
      updated.categoryId
        ? categoryRepository.findById(userId, updated.categoryId)
        : Promise.resolve(null),
    ]);

    const spentMinor =
      updated.categoryId === null
        ? spend.overallMinor
        : (spend.byCategory.get(updated.categoryId) ?? 0);

    const evaluation = evaluateBudgetProgress({
      spentMinor,
      limitMinor: updated.amount,
      alertThreshold: updated.alertThreshold,
      monthKey: windows.monthKey,
      thresholdAlertSentMonth: updated.thresholdAlertSentMonth,
      exceededAlertSentMonth: updated.exceededAlertSentMonth,
    });

    return {
      id: String(updated._id),
      userId: updated.userId,
      categoryId: updated.categoryId,
      label:
        updated.categoryId === null ? 'Overall Monthly Budget' : (cat?.name ?? 'Category Budget'),
      period: updated.period,
      amount: Math.trunc(updated.amount),
      alertThreshold: Math.trunc(updated.alertThreshold),
      spentMinor: evaluation.spentMinor,
      remainingMinor: evaluation.remainingMinor,
      overBudgetMinor: evaluation.overBudgetMinor,
      percentUsed: evaluation.percentUsed,
      status: evaluation.status,
      monthKey: windows.monthKey,
      createdAt: new Date(updated.createdAt).toISOString(),
      updatedAt: new Date(updated.updatedAt).toISOString(),
    };
  },

  async remove(userId: string, id: string): Promise<{ id: string }> {
    const deleted = await budgetRepository.softDeleteById(userId, id);
    if (!deleted) {
      throw new NotFoundError('Budget');
    }
    const windows = resolveExpenseSummaryWindows();
    await cacheDelete(
      CACHE_KEYS.BUDGETS_OVERVIEW(userId, windows.monthKey),
      CACHE_KEYS.DASHBOARD_SUMMARY(userId),
    );
    return { id: String(deleted._id) };
  },
};
