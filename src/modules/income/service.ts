import type { ClientSession } from 'mongoose';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@/constants/cache';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { withTransaction } from '@/lib/mongoose';
import { cacheDelete, cacheGet, cacheSet } from '@/lib/redis';
import { accountRepository } from '@/modules/accounts/repository';
import { auditService } from '@/modules/activity/service';
import { categoryRepository } from '@/modules/categories/repository';
import {
  buildIncomeSummaryMetrics,
  buildRecurrenceOccurrenceKey,
  collectDueOccurrences,
  computeIncomeBalanceDeltas,
  computeNextRecurrenceDate,
  isDateWithinOneYearAhead,
  resolveIncomeMonthWindows,
} from '@/modules/income/calculations';
import type { IncomeDocument, IncomeRecurrenceRuleRecord } from '@/modules/income/model';
import { incomeRepository } from '@/modules/income/repository';
import type {
  BulkIncomeInput,
  BulkIncomeResult,
  CreateIncomeInput,
  CronRecurringResult,
  IncomeDTO,
  IncomeSummaryQuery,
  IncomeSummaryResponse,
  ListIncomeQuery,
  UpdateIncomeInput,
} from '@/modules/income/schema';
import type { PaginationMeta } from '@/types/api';

function toIncomeDTO(doc: IncomeDocument): IncomeDTO {
  return {
    id: String(doc._id),
    userId: doc.userId,
    accountId: doc.accountId,
    categoryId: doc.categoryId,
    amount: Math.trunc(doc.amount),
    currency: doc.currency,
    date: new Date(doc.date).toISOString(),
    title: doc.title,
    notes: doc.notes ?? '',
    tags: Array.isArray(doc.tags) ? doc.tags : [],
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
    status: doc.status,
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
      logger.warn('MongoDB standalone instance detected; executing income write sequentially');
      return work(undefined);
    }
    throw error;
  }
}

async function invalidateIncomeCaches(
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
    keys.push(CACHE_KEYS.INCOME_SUMMARY(userId, monthKey));
    keys.push(CACHE_KEYS.CATEGORY_TREE(userId, monthKey));
  }

  await cacheDelete(...keys);
}

async function assertOwnedAccountAndIncomeCategory(
  userId: string,
  accountId: string,
  categoryId: string,
  session?: ClientSession,
): Promise<{ accountCurrency: CurrencyCode }> {
  const [account, category] = await Promise.all([
    accountRepository.findById(userId, accountId, { session }),
    categoryRepository.findById(userId, categoryId, { session }),
  ]);

  if (!account) {
    throw new NotFoundError('Selected account does not exist or does not belong to you');
  }
  if (account.isArchived) {
    throw new ValidationError('Cannot record income against an archived account');
  }

  if (!category) {
    throw new NotFoundError('Selected category does not exist or does not belong to you');
  }
  if (category.isArchived) {
    throw new ValidationError('Cannot assign income to an archived category');
  }
  if (category.type !== 'income') {
    throw new ValidationError('Selected category must be an income category');
  }

  return { accountCurrency: account.currency };
}

function buildRecurrenceRuleRecord(
  input: NonNullable<CreateIncomeInput['recurrenceRule']>,
  entryDate: Date,
): IncomeRecurrenceRuleRecord {
  const startDate = new Date(input.startDate);
  const endDate = input.endDate ? new Date(input.endDate) : null;

  let nextRunAt: Date | null = input.nextRunAt
    ? new Date(input.nextRunAt)
    : computeNextRecurrenceDate(
        startDate.getTime() >= entryDate.getTime() ? startDate : entryDate,
        input.frequency,
        input.interval,
      );

  if (endDate && nextRunAt && nextRunAt.getTime() > endDate.getTime()) {
    nextRunAt = null;
  }

  return {
    frequency: input.frequency,
    interval: Math.trunc(input.interval),
    startDate,
    endDate,
    nextRunAt,
  };
}

export const incomeService = {
  async listIncome(
    userId: string,
    query: ListIncomeQuery,
  ): Promise<{ items: IncomeDTO[]; pagination: PaginationMeta }> {
    const result = await incomeRepository.findFilteredPaginated(userId, query);
    return {
      items: result.items.map(toIncomeDTO),
      pagination: result.pagination,
    };
  },

  async getIncomeById(userId: string, id: string): Promise<IncomeDTO> {
    const doc = await incomeRepository.findById(userId, id);
    if (!doc) {
      throw new NotFoundError('Income record not found');
    }
    return toIncomeDTO(doc);
  },

  async createIncome(userId: string, input: CreateIncomeInput): Promise<IncomeDTO> {
    const entryDate = new Date(input.date);
    if (!isDateWithinOneYearAhead(entryDate)) {
      throw new ValidationError('Income date cannot be more than 1 year ahead');
    }

    const created = await runAtomic(async (session) => {
      const { accountCurrency } = await assertOwnedAccountAndIncomeCategory(
        userId,
        input.accountId,
        input.categoryId,
        session,
      );

      const recurrenceRule =
        input.isRecurring && input.recurrenceRule
          ? buildRecurrenceRuleRecord(input.recurrenceRule, entryDate)
          : null;

      const doc = await incomeRepository.create(
        userId,
        {
          accountId: input.accountId,
          categoryId: input.categoryId,
          amount: Math.trunc(input.amount),
          currency: input.currency ?? accountCurrency,
          date: entryDate,
          title: input.title,
          notes: input.notes ?? '',
          tags: input.tags ?? [],
          attachments: input.attachments ?? [],
          isRecurring: Boolean(input.isRecurring),
          recurrenceRule,
          recurrenceParentId: null,
          recurrenceOccurrenceKey: null,
          status: input.status,
        },
        session,
      );

      const deltas = computeIncomeBalanceDeltas(null, {
        accountId: doc.accountId,
        amount: doc.amount,
        status: doc.status,
        deleted: false,
      });

      for (const [accountId, deltaMinor] of deltas.entries()) {
        await accountRepository.incrementBalance(userId, accountId, deltaMinor, session);
      }

      return doc;
    });

    await invalidateIncomeCaches(userId, [created.accountId], [new Date(created.date)]);
    const createdDto = toIncomeDTO(created);
    await auditService.record({
      userId,
      entity: 'income',
      entityId: createdDto.id,
      entityLabel: createdDto.title,
      action: 'create',
      after: createdDto as unknown as Record<string, unknown>,
    });
    return createdDto;
  },

  async updateIncome(userId: string, id: string, input: UpdateIncomeInput): Promise<IncomeDTO> {
    const { beforeDoc, updated, affectedAccounts, affectedDates, wasRestore } = await runAtomic(
      async (session) => {
      const existing = await incomeRepository.findById(userId, id, {
        includeDeleted: Boolean(input.restore),
        session,
      });

      if (!existing) {
        throw new NotFoundError('Income record not found');
      }

      if (input.restore) {
        const restored = await incomeRepository.restoreById(userId, id, session);
        if (!restored) {
          throw new NotFoundError('Income record not found');
        }

        const deltas = computeIncomeBalanceDeltas(
          {
            accountId: existing.accountId,
            amount: existing.amount,
            status: existing.status,
            deleted: Boolean(existing.deletedAt),
          },
          {
            accountId: restored.accountId,
            amount: restored.amount,
            status: restored.status,
            deleted: false,
          },
        );

        for (const [accountId, deltaMinor] of deltas.entries()) {
          await accountRepository.incrementBalance(userId, accountId, deltaMinor, session);
        }

        return {
          beforeDoc: existing,
          updated: restored,
          affectedAccounts: [restored.accountId],
          affectedDates: [new Date(restored.date)],
          wasRestore: true,
        };
      }

      const nextAccountId = input.accountId ?? existing.accountId;
      const nextCategoryId = input.categoryId ?? existing.categoryId;
      const nextDate = input.date ? new Date(input.date) : new Date(existing.date);

      if (input.date && !isDateWithinOneYearAhead(nextDate)) {
        throw new ValidationError('Income date cannot be more than 1 year ahead');
      }

      if (input.accountId || input.categoryId) {
        await assertOwnedAccountAndIncomeCategory(userId, nextAccountId, nextCategoryId, session);
      }

      const nextIsRecurring =
        input.isRecurring !== undefined ? input.isRecurring : existing.isRecurring;

      let nextRecurrenceRule = existing.recurrenceRule;
      if (!nextIsRecurring) {
        nextRecurrenceRule = null;
      } else if (input.recurrenceRule) {
        nextRecurrenceRule = buildRecurrenceRuleRecord(input.recurrenceRule, nextDate);
      } else if (nextIsRecurring && !existing.recurrenceRule) {
        throw new ValidationError('Recurrence rule is required when recurring income is enabled');
      }

      const updateFields: Record<string, unknown> = {
        isRecurring: nextIsRecurring,
        recurrenceRule: nextRecurrenceRule,
      };
      if (input.accountId !== undefined) updateFields.accountId = input.accountId;
      if (input.categoryId !== undefined) updateFields.categoryId = input.categoryId;
      if (input.amount !== undefined) updateFields.amount = Math.trunc(input.amount);
      if (input.currency !== undefined) updateFields.currency = input.currency;
      if (input.date !== undefined) updateFields.date = nextDate;
      if (input.title !== undefined) updateFields.title = input.title;
      if (input.notes !== undefined) updateFields.notes = input.notes;
      if (input.tags !== undefined) updateFields.tags = input.tags;
      if (input.attachments !== undefined) updateFields.attachments = input.attachments;
      if (input.status !== undefined) updateFields.status = input.status;

      const saved = await incomeRepository.updateById(
        userId,
        id,
        { $set: updateFields },
        session,
      );
      if (!saved) {
        throw new NotFoundError('Income record not found');
      }

      const deltas = computeIncomeBalanceDeltas(
        {
          accountId: existing.accountId,
          amount: existing.amount,
          status: existing.status,
          deleted: false,
        },
        {
          accountId: saved.accountId,
          amount: saved.amount,
          status: saved.status,
          deleted: false,
        },
      );

      for (const [accountId, deltaMinor] of deltas.entries()) {
        await accountRepository.incrementBalance(userId, accountId, deltaMinor, session);
      }

      return {
        beforeDoc: existing,
        updated: saved,
        affectedAccounts: [existing.accountId, saved.accountId],
        affectedDates: [new Date(existing.date), new Date(saved.date)],
        wasRestore: false,
      };
    });

    await invalidateIncomeCaches(userId, affectedAccounts, affectedDates);
    const updatedDto = toIncomeDTO(updated);
    await auditService.record({
      userId,
      entity: 'income',
      entityId: updatedDto.id,
      entityLabel: updatedDto.title,
      action: wasRestore ? 'restore' : 'update',
      before: wasRestore ? null : (toIncomeDTO(beforeDoc) as unknown as Record<string, unknown>),
      after: updatedDto as unknown as Record<string, unknown>,
    });
    return updatedDto;
  },

  async deleteIncome(userId: string, id: string): Promise<{ id: string; deleted: boolean }> {
    const deletedDoc = await runAtomic(async (session) => {
      const existing = await incomeRepository.findById(userId, id, { session });
      if (!existing) {
        throw new NotFoundError('Income record not found');
      }

      const removed = await incomeRepository.softDeleteById(userId, id, session);
      if (!removed) {
        throw new NotFoundError('Income record not found');
      }

      const deltas = computeIncomeBalanceDeltas(
        {
          accountId: existing.accountId,
          amount: existing.amount,
          status: existing.status,
          deleted: false,
        },
        null,
      );

      for (const [accountId, deltaMinor] of deltas.entries()) {
        await accountRepository.incrementBalance(userId, accountId, deltaMinor, session);
      }

      return existing;
    });

    await invalidateIncomeCaches(userId, [deletedDoc.accountId], [new Date(deletedDoc.date)]);
    await auditService.record({
      userId,
      entity: 'income',
      entityId: String(deletedDoc._id),
      entityLabel: deletedDoc.title,
      action: 'delete',
      before: toIncomeDTO(deletedDoc) as unknown as Record<string, unknown>,
    });
    return { id, deleted: true };
  },

  async bulkAction(userId: string, input: BulkIncomeInput): Promise<BulkIncomeResult> {
    if (input.action === 'change_category') {
      const { affectedCount, matchedIds, affectedAccounts, affectedDates } = await runAtomic(
        async (session) => {
          const category = await categoryRepository.findById(userId, input.categoryId, { session });
          if (!category) {
            throw new NotFoundError('Target category does not exist or does not belong to you');
          }
          if (category.isArchived || category.type !== 'income') {
            throw new ValidationError('Target category must be an active income category');
          }

          const existing = await incomeRepository.findByIds(userId, input.ids, session);
          const ids = existing.map((doc) => String(doc._id));
          const count = await incomeRepository.bulkChangeCategory(
            userId,
            ids,
            input.categoryId,
            session,
          );

          return {
            affectedCount: count,
            matchedIds: ids,
            affectedAccounts: existing.map((d) => d.accountId),
            affectedDates: existing.map((d) => new Date(d.date)),
          };
        },
      );

      await invalidateIncomeCaches(userId, affectedAccounts, affectedDates);
      return {
        action: 'change_category',
        affectedCount,
        ids: matchedIds,
      };
    }

    // Bulk soft delete with atomic per-account balance reversal
    const { affectedCount, matchedIds, affectedAccounts, affectedDates } = await runAtomic(
      async (session) => {
        const existing = await incomeRepository.findByIds(userId, input.ids, session);
        if (existing.length === 0) {
          return {
            affectedCount: 0,
            matchedIds: [] as string[],
            affectedAccounts: [] as string[],
            affectedDates: [] as Date[],
          };
        }

        const ids = existing.map((doc) => String(doc._id));
        const count = await incomeRepository.bulkSoftDelete(userId, ids, session);

        const accountReversals = new Map<string, number>();
        for (const doc of existing) {
          if (doc.status === 'received') {
            accountReversals.set(
              doc.accountId,
              (accountReversals.get(doc.accountId) ?? 0) - Math.abs(Math.trunc(doc.amount)),
            );
          }
        }

        for (const [accountId, deltaMinor] of accountReversals.entries()) {
          if (deltaMinor !== 0) {
            await accountRepository.incrementBalance(userId, accountId, deltaMinor, session);
          }
        }

        return {
          affectedCount: count,
          matchedIds: ids,
          affectedAccounts: existing.map((d) => d.accountId),
          affectedDates: existing.map((d) => new Date(d.date)),
        };
      },
    );

    await invalidateIncomeCaches(userId, affectedAccounts, affectedDates);
    return {
      action: 'delete',
      affectedCount,
      ids: matchedIds,
    };
  },

  async getSummary(
    userId: string,
    query: IncomeSummaryQuery,
    fallbackCurrency: CurrencyCode = DEFAULT_CURRENCY,
  ): Promise<IncomeSummaryResponse> {
    const windows = resolveIncomeMonthWindows(query.month);
    const cacheKey = CACHE_KEYS.INCOME_SUMMARY(userId, windows.monthKey);
    const cached = await cacheGet<IncomeSummaryResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const aggregated = await incomeRepository.aggregateSummary(userId, windows);
    const metrics = buildIncomeSummaryMetrics({
      thisMonthMinor: aggregated.thisMonthMinor,
      lastMonthMinor: aggregated.lastMonthMinor,
      thisMonthCount: aggregated.thisMonthCount,
      recurringActiveCount: aggregated.recurringActiveCount,
      topSource: aggregated.topSource,
      monthlyTotals: aggregated.monthlyTotals,
      sparklineMonths: windows.sparklineMonths,
    });

    const summary: IncomeSummaryResponse = {
      monthKey: windows.monthKey,
      currency: fallbackCurrency,
      ...metrics,
    };

    await cacheSet(cacheKey, summary, CACHE_TTL_SECONDS.INCOME_SUMMARY);
    return summary;
  },

  /**
   * Idempotent Vercel Cron processor that materializes due recurring income occurrences,
   * credits destination account balances atomically, and advances each template's nextRunAt.
   */
  async processRecurringCron(asOf: Date = new Date()): Promise<CronRecurringResult> {
    const templates = await incomeRepository.findDueRecurringTemplates(asOf);
    let createdOccurrences = 0;
    let skippedDuplicates = 0;

    for (const template of templates) {
      if (!template.recurrenceRule) continue;

      const { occurrences, nextRunAt } = collectDueOccurrences(template.recurrenceRule, asOf);
      const templateId = String(template._id);

      const touchedDates: Date[] = [];

      await runAtomic(async (session) => {
        // Verify account is still active before crediting
        const account = await accountRepository.findById(template.userId, template.accountId, {
          session,
        });
        if (!account || account.isArchived) {
          await incomeRepository.advanceTemplateNextRun(template.userId, templateId, null, session);
          return;
        }

        let totalCreditMinor = 0;

        for (const occurrenceDate of occurrences) {
          const occurrenceKey = buildRecurrenceOccurrenceKey(templateId, occurrenceDate);
          const alreadyExists = await incomeRepository.existsByOccurrenceKey(
            template.userId,
            occurrenceKey,
            session,
          );
          if (alreadyExists) {
            skippedDuplicates += 1;
            continue;
          }

          try {
            await incomeRepository.create(
              template.userId,
              {
                accountId: template.accountId,
                categoryId: template.categoryId,
                amount: Math.trunc(template.amount),
                currency: template.currency,
                date: occurrenceDate,
                title: template.title,
                notes: template.notes,
                tags: template.tags,
                attachments: [],
                isRecurring: false,
                recurrenceRule: null,
                recurrenceParentId: templateId,
                recurrenceOccurrenceKey: occurrenceKey,
                status: 'received',
              },
              session,
            );
            totalCreditMinor += Math.abs(Math.trunc(template.amount));
            createdOccurrences += 1;
            touchedDates.push(occurrenceDate);
          } catch (error) {
            const mongoCode =
              typeof error === 'object' && error !== null && 'code' in error
                ? (error as { code?: number }).code
                : undefined;
            if (mongoCode === 11000) {
              skippedDuplicates += 1;
              continue;
            }
            throw error;
          }
        }

        if (totalCreditMinor > 0) {
          await accountRepository.incrementBalance(
            template.userId,
            template.accountId,
            totalCreditMinor,
            session,
          );
        }

        await incomeRepository.advanceTemplateNextRun(
          template.userId,
          templateId,
          nextRunAt,
          session,
        );
      });

      if (touchedDates.length > 0) {
        await invalidateIncomeCaches(template.userId, [template.accountId], touchedDates);
      }
    }

    return {
      processedTemplates: templates.length,
      createdOccurrences,
      skippedDuplicates,
      executedAt: asOf.toISOString(),
    };
  },
};
