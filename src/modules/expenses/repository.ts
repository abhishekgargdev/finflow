import type { ClientSession, QueryFilter } from 'mongoose';
import { PAGINATION_DEFAULTS } from '@/constants/app';
import { BaseRepository, type PaginatedResult } from '@/lib/base-repository';
import { connectToDatabase, escapeRegex } from '@/lib/mongoose';
import type { ExpenseSummaryWindows } from '@/modules/expenses/calculations';
import {
  BudgetModel,
  ExpenseModel,
  type BudgetDocument,
  type ExpenseDocument,
} from '@/modules/expenses/model';
import type { ListExpensesQuery } from '@/modules/expenses/schema';

export interface ExpenseSummaryAggregation {
  todayMinor: number;
  weekMinor: number;
  monthMinor: number;
  monthCount: number;
  biggestExpense: {
    id: string;
    merchant: string;
    amountMinor: number;
    date: Date;
    categoryId: string;
  } | null;
  categoryBuckets: Array<{
    categoryId: string;
    totalMinor: number;
    count: number;
  }>;
  recurringTemplates: Array<{
    amount: number;
    frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
    interval: number;
  }>;
}

export class ExpenseRepository extends BaseRepository<ExpenseDocument> {
  constructor() {
    super(ExpenseModel, {
      allowedSortFields: ['date', 'amount', 'merchant', 'createdAt'],
      defaultSortField: 'date',
    });
  }

  /**
   * Lists user expenses with full filtering (date range, account, category, subcategory,
   * payment method, tag, recurring/split flags, amount bounds, search), sorting, and pagination.
   */
  async findFilteredPaginated(
    userId: string,
    query: ListExpensesQuery,
  ): Promise<PaginatedResult<ExpenseDocument>> {
    await connectToDatabase();

    const page = Math.max(1, Math.trunc(query.page ?? PAGINATION_DEFAULTS.PAGE));
    const limit = Math.min(
      PAGINATION_DEFAULTS.MAX_LIMIT,
      Math.max(1, Math.trunc(query.limit ?? PAGINATION_DEFAULTS.LIMIT)),
    );
    const skip = (page - 1) * limit;

    const filter: QueryFilter<ExpenseDocument> = {
      userId,
      deletedAt: null,
    };

    if (query.accountId) filter.accountId = query.accountId;
    if (query.categoryId) filter.categoryId = query.categoryId;
    if (query.subCategoryId) filter.subCategoryId = query.subCategoryId;
    if (query.paymentMethod) filter.paymentMethod = query.paymentMethod;
    if (query.tag) filter.tags = query.tag;
    if (query.isRecurring !== undefined) filter.isRecurring = query.isRecurring;
    if (query.isSplit !== undefined) filter.isSplit = query.isSplit;

    if (query.from || query.to) {
      const dateRange: Record<string, Date> = {};
      if (query.from) dateRange.$gte = new Date(query.from);
      if (query.to) dateRange.$lte = new Date(query.to);
      filter.date = dateRange;
    }

    if (query.minAmount !== undefined || query.maxAmount !== undefined) {
      const amountRange: Record<string, number> = {};
      if (query.minAmount !== undefined) amountRange.$gte = Math.trunc(query.minAmount);
      if (query.maxAmount !== undefined) amountRange.$lte = Math.trunc(query.maxAmount);
      filter.amount = amountRange;
    }

    if (query.search && query.search.trim().length > 0) {
      const regex = new RegExp(escapeRegex(query.search.trim()), 'i');
      filter.$or = [{ merchant: regex }, { notes: regex }, { tags: regex }];
    }

    const sortField = this.allowedSortFields.has(query.sortBy) ? query.sortBy : 'date';
    const sortDir = query.sortOrder === 'asc' ? 1 : -1;

    const [items, total] = await Promise.all([
      this.model
        .find(filter)
        .sort({ [sortField]: sortDir, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean<ExpenseDocument[]>()
        .exec(),
      this.model.countDocuments(filter).exec(),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }

  async findByIds(
    userId: string,
    ids: readonly string[],
    session?: ClientSession,
  ): Promise<ExpenseDocument[]> {
    if (ids.length === 0) return [];
    await connectToDatabase();
    return this.model
      .find({ _id: { $in: ids }, userId, deletedAt: null })
      .session(session ?? null)
      .lean<ExpenseDocument[]>()
      .exec();
  }

  async bulkSoftDelete(
    userId: string,
    ids: readonly string[],
    session?: ClientSession,
  ): Promise<number> {
    if (ids.length === 0) return 0;
    await connectToDatabase();
    const res = await this.model
      .updateMany(
        { _id: { $in: ids }, userId, deletedAt: null },
        { $set: { deletedAt: new Date() } },
        { session },
      )
      .exec();
    return res.modifiedCount ?? 0;
  }

  async bulkUpdateCategory(
    userId: string,
    ids: readonly string[],
    categoryId: string,
    subCategoryId: string | null,
    session?: ClientSession,
  ): Promise<number> {
    if (ids.length === 0) return 0;
    await connectToDatabase();
    const res = await this.model
      .updateMany(
        { _id: { $in: ids }, userId, deletedAt: null },
        { $set: { categoryId, subCategoryId } },
        { session },
      )
      .exec();
    return res.modifiedCount ?? 0;
  }

  async findDeletedById(
    userId: string,
    id: string,
    session?: ClientSession,
  ): Promise<ExpenseDocument | null> {
    await connectToDatabase();
    return this.model
      .findOne({ _id: id, userId, deletedAt: { $ne: null } })
      .session(session ?? null)
      .lean<ExpenseDocument>()
      .exec();
  }

  async restoreSoftDeleted(
    userId: string,
    id: string,
    session?: ClientSession,
  ): Promise<ExpenseDocument | null> {
    await connectToDatabase();
    return this.model
      .findOneAndUpdate(
        { _id: id, userId, deletedAt: { $ne: null } },
        { $set: { deletedAt: null } },
        { returnDocument: 'after', session },
      )
      .lean<ExpenseDocument>()
      .exec();
  }

  /**
   * Finds the most frequently used category for a normalized merchant name across the user's history.
   */
  async findMostFrequentCategoryForMerchant(
    userId: string,
    normalizedMerchant: string,
  ): Promise<{ categoryId: string; subCategoryId: string | null } | null> {
    await connectToDatabase();
    const rows = await this.model
      .aggregate<{
        _id: { categoryId: string; subCategoryId: string | null };
        count: number;
        latestDate: Date;
      }>([
        {
          $match: {
            userId,
            normalizedMerchant,
            deletedAt: null,
          },
        },
        {
          $group: {
            _id: { categoryId: '$categoryId', subCategoryId: '$subCategoryId' },
            count: { $sum: 1 },
            latestDate: { $max: '$date' },
          },
        },
        { $sort: { count: -1, latestDate: -1 } },
        { $limit: 1 },
      ])
      .exec();

    const best = rows[0];
    if (!best?._id?.categoryId) return null;
    return {
      categoryId: best._id.categoryId,
      subCategoryId: best._id.subCategoryId ?? null,
    };
  }

  /**
   * Lists active recurring expense templates (subscriptions & bills) ordered by next due date.
   */
  async findRecurringTemplatesForUser(userId: string): Promise<ExpenseDocument[]> {
    await connectToDatabase();
    return this.model
      .find({
        userId,
        isRecurring: true,
        recurrenceParentId: null,
        deletedAt: null,
      })
      .sort({ 'recurrenceRule.nextRunAt': 1, date: -1 })
      .limit(100)
      .lean<ExpenseDocument[]>()
      .exec();
  }

  /**
   * Finds due recurring templates globally for the protected Vercel Cron runner.
   */
  async findDueRecurringTemplates(asOf: Date, limit = 200): Promise<ExpenseDocument[]> {
    await connectToDatabase();
    return this.model
      .find({
        isRecurring: true,
        recurrenceParentId: null,
        deletedAt: null,
        'recurrenceRule.nextRunAt': { $ne: null, $lte: asOf },
      })
      .sort({ 'recurrenceRule.nextRunAt': 1 })
      .limit(limit)
      .lean<ExpenseDocument[]>()
      .exec();
  }

  async existsByOccurrenceKey(
    userId: string,
    occurrenceKey: string,
    session?: ClientSession,
  ): Promise<boolean> {
    await connectToDatabase();
    const doc = await this.model
      .findOne({ userId, recurrenceOccurrenceKey: occurrenceKey })
      .select({ _id: 1 })
      .session(session ?? null)
      .lean<{ _id: unknown }>()
      .exec();
    return Boolean(doc);
  }

  async updateRecurrenceNextRun(
    userId: string,
    id: string,
    nextRunAt: Date | null,
    session?: ClientSession,
  ): Promise<void> {
    await connectToDatabase();
    await this.model
      .updateOne(
        { _id: id, userId, deletedAt: null },
        { $set: { 'recurrenceRule.nextRunAt': nextRunAt } },
        { session },
      )
      .exec();
  }

  /**
   * Aggregates Today, Week, Month totals, biggest expense, top categories, and recurring templates.
   */
  async aggregateSummary(
    userId: string,
    windows: ExpenseSummaryWindows,
  ): Promise<ExpenseSummaryAggregation> {
    await connectToDatabase();

    const [todayRows, weekRows, monthTotals, topCategoryRows, biggestDoc, recurringDocs] =
      await Promise.all([
        this.model
          .aggregate<{ totalMinor: number }>([
            {
              $match: {
                userId,
                deletedAt: null,
                date: { $gte: windows.todayStartUtc, $lt: windows.todayEndUtc },
              },
            },
            { $group: { _id: null, totalMinor: { $sum: '$amount' } } },
          ])
          .exec(),
        this.model
          .aggregate<{ totalMinor: number }>([
            {
              $match: {
                userId,
                deletedAt: null,
                date: { $gte: windows.weekStartUtc, $lt: windows.weekEndUtc },
              },
            },
            { $group: { _id: null, totalMinor: { $sum: '$amount' } } },
          ])
          .exec(),
        this.model
          .aggregate<{ totalMinor: number; count: number }>([
            {
              $match: {
                userId,
                deletedAt: null,
                date: { $gte: windows.monthStartUtc, $lt: windows.monthEndUtc },
              },
            },
            { $group: { _id: null, totalMinor: { $sum: '$amount' }, count: { $sum: 1 } } },
          ])
          .exec(),
        this.model
          .aggregate<{ _id: string; totalMinor: number; count: number }>([
            {
              $match: {
                userId,
                deletedAt: null,
                date: { $gte: windows.monthStartUtc, $lt: windows.monthEndUtc },
              },
            },
            {
              $group: {
                _id: '$categoryId',
                totalMinor: { $sum: '$amount' },
                count: { $sum: 1 },
              },
            },
            { $sort: { totalMinor: -1 } },
            { $limit: 10 },
          ])
          .exec(),
        this.model
          .findOne({
            userId,
            deletedAt: null,
            date: { $gte: windows.monthStartUtc, $lt: windows.monthEndUtc },
          })
          .sort({ amount: -1, date: -1 })
          .select({ _id: 1, merchant: 1, amount: 1, date: 1, categoryId: 1 })
          .lean<Pick<ExpenseDocument, '_id' | 'merchant' | 'amount' | 'date' | 'categoryId'>>()
          .exec(),
        this.model
          .find({
            userId,
            isRecurring: true,
            recurrenceParentId: null,
            deletedAt: null,
          })
          .select({ amount: 1, recurrenceRule: 1 })
          .limit(100)
          .lean<Array<Pick<ExpenseDocument, 'amount' | 'recurrenceRule'>>>()
          .exec(),
      ]);

    return {
      todayMinor: Math.trunc(todayRows[0]?.totalMinor ?? 0),
      weekMinor: Math.trunc(weekRows[0]?.totalMinor ?? 0),
      monthMinor: Math.trunc(monthTotals[0]?.totalMinor ?? 0),
      monthCount: Math.trunc(monthTotals[0]?.count ?? 0),
      biggestExpense: biggestDoc
        ? {
            id: String(biggestDoc._id),
            merchant: biggestDoc.merchant,
            amountMinor: Math.trunc(biggestDoc.amount),
            date: new Date(biggestDoc.date),
            categoryId: biggestDoc.categoryId,
          }
        : null,
      categoryBuckets: topCategoryRows.map((row) => ({
        categoryId: String(row._id),
        totalMinor: Math.trunc(row.totalMinor ?? 0),
        count: Math.trunc(row.count ?? 0),
      })),
      recurringTemplates: recurringDocs
        .filter((doc) => Boolean(doc.recurrenceRule))
        .map((doc) => ({
          amount: Math.trunc(doc.amount),
          frequency: doc.recurrenceRule!.frequency,
          interval: Math.trunc(doc.recurrenceRule!.interval),
        })),
    };
  }

  /**
   * Computes monthly spend totals both overall and per categoryId for budget progress evaluation.
   */
  async aggregateMonthlySpendByCategory(
    userId: string,
    monthStartUtc: Date,
    monthEndUtc: Date,
    session?: ClientSession,
  ): Promise<{ overallMinor: number; byCategory: Map<string, number> }> {
    await connectToDatabase();
    const pipeline = [
      {
        $match: {
          userId,
          deletedAt: null,
          date: { $gte: monthStartUtc, $lt: monthEndUtc },
        },
      },
      {
        $group: {
          _id: '$categoryId',
          totalMinor: { $sum: '$amount' },
        },
      },
    ];

    const aggregate = this.model.aggregate<{ _id: string; totalMinor: number }>(pipeline);
    if (session) {
      aggregate.session(session);
    }
    const rows = await aggregate.exec();

    const byCategory = new Map<string, number>();
    let overallMinor = 0;

    for (const row of rows) {
      const value = Math.max(0, Math.trunc(row.totalMinor ?? 0));
      byCategory.set(String(row._id), value);
      overallMinor += value;
    }

    return { overallMinor, byCategory };
  }
}

export class BudgetRepository extends BaseRepository<BudgetDocument> {
  constructor() {
    super(BudgetModel, {
      allowedSortFields: ['amount', 'alertThreshold', 'createdAt'],
      defaultSortField: 'createdAt',
    });
  }

  async findAllForUser(userId: string, session?: ClientSession): Promise<BudgetDocument[]> {
    await connectToDatabase();
    return this.model
      .find({ userId, deletedAt: null })
      .sort({ categoryId: 1, createdAt: 1 })
      .limit(100)
      .session(session ?? null)
      .lean<BudgetDocument[]>()
      .exec();
  }

  async findByScope(
    userId: string,
    categoryId: string | null,
    period: 'monthly' = 'monthly',
    session?: ClientSession,
  ): Promise<BudgetDocument | null> {
    await connectToDatabase();
    return this.model
      .findOne({ userId, categoryId, period, deletedAt: null })
      .session(session ?? null)
      .lean<BudgetDocument>()
      .exec();
  }

  async findApplicableForCategory(userId: string, categoryId: string): Promise<BudgetDocument[]> {
    await connectToDatabase();
    return this.model
      .find({
        userId,
        deletedAt: null,
        period: 'monthly',
        $or: [{ categoryId: null }, { categoryId }],
      })
      .lean<BudgetDocument[]>()
      .exec();
  }

  async markAlertSent(
    userId: string,
    budgetId: string,
    level: 'warning' | 'exceeded',
    monthKey: string,
  ): Promise<void> {
    await connectToDatabase();
    const updateFields: Record<string, string> =
      level === 'exceeded'
        ? { exceededAlertSentMonth: monthKey, thresholdAlertSentMonth: monthKey }
        : { thresholdAlertSentMonth: monthKey };

    await this.model
      .updateOne({ _id: budgetId, userId, deletedAt: null }, { $set: updateFields })
      .exec();
  }
}

export const expenseRepository = new ExpenseRepository();
export const budgetRepository = new BudgetRepository();
