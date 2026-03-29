import type { ClientSession, QueryFilter } from 'mongoose';
import { PAGINATION_DEFAULTS } from '@/constants/app';
import { BaseRepository, type PaginatedResult } from '@/lib/base-repository';
import { connectToDatabase, escapeRegex } from '@/lib/mongoose';
import { IncomeModel, type IncomeDocument } from '@/modules/income/model';
import type { IncomeTopSource, ListIncomeQuery } from '@/modules/income/schema';

export interface IncomeSummaryAggregation {
  thisMonthMinor: number;
  thisMonthCount: number;
  lastMonthMinor: number;
  recurringActiveCount: number;
  topSource: IncomeTopSource | null;
  monthlyTotals: Map<string, { totalMinor: number; count: number }>;
}

export class IncomeRepository extends BaseRepository<IncomeDocument> {
  constructor() {
    super(IncomeModel, {
      allowedSortFields: ['date', 'amount', 'title', 'createdAt'],
      defaultSortField: 'date',
    });
  }

  /**
   * Lists user income entries with date range, account, category, tag, status,
   * amount bounds, search, sorting, and bounded pagination.
   */
  async findFilteredPaginated(
    userId: string,
    query: ListIncomeQuery,
  ): Promise<PaginatedResult<IncomeDocument>> {
    await connectToDatabase();

    const page = Math.max(1, Math.trunc(query.page ?? PAGINATION_DEFAULTS.PAGE));
    const limit = Math.min(
      PAGINATION_DEFAULTS.MAX_LIMIT,
      Math.max(1, Math.trunc(query.limit ?? PAGINATION_DEFAULTS.LIMIT)),
    );
    const skip = (page - 1) * limit;

    const filter: QueryFilter<IncomeDocument> = {
      userId,
      deletedAt: null,
    };

    if (query.accountId) filter.accountId = query.accountId;
    if (query.categoryId) filter.categoryId = query.categoryId;
    if (query.status) filter.status = query.status;
    if (query.isRecurring !== undefined) filter.isRecurring = query.isRecurring;
    if (query.tag) filter.tags = query.tag;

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
      filter.$or = [{ title: regex }, { notes: regex }, { tags: regex }];
    }

    const sortField = this.allowedSortFields.has(query.sortBy) ? query.sortBy : 'date';
    const sortDir = query.sortOrder === 'asc' ? 1 : -1;

    const [items, total] = await Promise.all([
      this.model
        .find(filter)
        .sort({ [sortField]: sortDir, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean<IncomeDocument[]>()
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
  ): Promise<IncomeDocument[]> {
    if (ids.length === 0) return [];
    await connectToDatabase();
    return this.model
      .find({ _id: { $in: ids }, userId, deletedAt: null })
      .session(session ?? null)
      .lean<IncomeDocument[]>()
      .exec();
  }

  async bulkSoftDelete(
    userId: string,
    ids: readonly string[],
    session?: ClientSession,
  ): Promise<number> {
    if (ids.length === 0) return 0;
    await connectToDatabase();
    const result = await this.model
      .updateMany(
        { _id: { $in: ids }, userId, deletedAt: null },
        { $set: { deletedAt: new Date() } },
        { session },
      )
      .exec();
    return result.modifiedCount ?? 0;
  }

  async bulkChangeCategory(
    userId: string,
    ids: readonly string[],
    categoryId: string,
    session?: ClientSession,
  ): Promise<number> {
    if (ids.length === 0) return 0;
    await connectToDatabase();
    const result = await this.model
      .updateMany(
        { _id: { $in: ids }, userId, deletedAt: null },
        { $set: { categoryId } },
        { session },
      )
      .exec();
    return result.modifiedCount ?? 0;
  }

  /**
   * Aggregates current month, previous month, top source, active recurring templates,
   * and 6-month trend buckets from real MongoDB records.
   */
  async aggregateSummary(
    userId: string,
    windows: {
      thisMonthStart: Date;
      thisMonthEnd: Date;
      lastMonthStart: Date;
      lastMonthEnd: Date;
      sparklineStart: Date;
    },
  ): Promise<IncomeSummaryAggregation> {
    await connectToDatabase();

    const [thisMonthRows, lastMonthRows, topSourceRows, sparklineRows, recurringActiveCount] =
      await Promise.all([
        this.model
          .aggregate<{ totalMinor: number; count: number }>([
            {
              $match: {
                userId,
                deletedAt: null,
                status: 'received',
                date: { $gte: windows.thisMonthStart, $lt: windows.thisMonthEnd },
              },
            },
            {
              $group: {
                _id: null,
                totalMinor: { $sum: '$amount' },
                count: { $sum: 1 },
              },
            },
          ])
          .exec(),
        this.model
          .aggregate<{ totalMinor: number }>([
            {
              $match: {
                userId,
                deletedAt: null,
                status: 'received',
                date: { $gte: windows.lastMonthStart, $lt: windows.lastMonthEnd },
              },
            },
            {
              $group: {
                _id: null,
                totalMinor: { $sum: '$amount' },
              },
            },
          ])
          .exec(),
        this.model
          .aggregate<{ _id: string; totalMinor: number; count: number }>([
            {
              $match: {
                userId,
                deletedAt: null,
                status: 'received',
                date: { $gte: windows.thisMonthStart, $lt: windows.thisMonthEnd },
              },
            },
            {
              $group: {
                _id: '$title',
                totalMinor: { $sum: '$amount' },
                count: { $sum: 1 },
              },
            },
            { $sort: { totalMinor: -1, count: -1 } },
            { $limit: 1 },
          ])
          .exec(),
        this.model
          .aggregate<{ _id: string; totalMinor: number; count: number }>([
            {
              $match: {
                userId,
                deletedAt: null,
                status: 'received',
                date: { $gte: windows.sparklineStart, $lt: windows.thisMonthEnd },
              },
            },
            {
              $group: {
                _id: { $dateToString: { format: '%Y-%m', date: '$date', timezone: 'UTC' } },
                totalMinor: { $sum: '$amount' },
                count: { $sum: 1 },
              },
            },
          ])
          .exec(),
        this.model
          .countDocuments({
            userId,
            deletedAt: null,
            isRecurring: true,
            status: { $ne: 'cancelled' },
            'recurrenceRule.nextRunAt': { $ne: null },
          })
          .exec(),
      ]);

    const monthlyTotals = new Map<string, { totalMinor: number; count: number }>();
    for (const row of sparklineRows) {
      if (row._id) {
        monthlyTotals.set(row._id, {
          totalMinor: Math.trunc(row.totalMinor ?? 0),
          count: Math.trunc(row.count ?? 0),
        });
      }
    }

    const top = topSourceRows[0];
    return {
      thisMonthMinor: Math.trunc(thisMonthRows[0]?.totalMinor ?? 0),
      thisMonthCount: Math.trunc(thisMonthRows[0]?.count ?? 0),
      lastMonthMinor: Math.trunc(lastMonthRows[0]?.totalMinor ?? 0),
      recurringActiveCount,
      topSource: top
        ? {
            title: top._id,
            totalMinor: Math.trunc(top.totalMinor),
            count: Math.trunc(top.count),
          }
        : null,
      monthlyTotals,
    };
  }

  /**
   * Finds recurring income templates whose next scheduled run is due on or before `asOf`.
   */
  async findDueRecurringTemplates(asOf: Date, limit = 200): Promise<IncomeDocument[]> {
    await connectToDatabase();
    return this.model
      .find({
        isRecurring: true,
        deletedAt: null,
        status: { $ne: 'cancelled' },
        recurrenceParentId: null,
        'recurrenceRule.nextRunAt': { $ne: null, $lte: asOf },
      })
      .sort({ 'recurrenceRule.nextRunAt': 1 })
      .limit(limit)
      .lean<IncomeDocument[]>()
      .exec();
  }

  async existsByOccurrenceKey(
    userId: string,
    occurrenceKey: string,
    session?: ClientSession,
  ): Promise<boolean> {
    await connectToDatabase();
    const existing = await this.model
      .findOne({ userId, recurrenceOccurrenceKey: occurrenceKey })
      .select({ _id: 1 })
      .session(session ?? null)
      .lean()
      .exec();
    return Boolean(existing);
  }

  async advanceTemplateNextRun(
    userId: string,
    templateId: string,
    nextRunAt: Date | null,
    session?: ClientSession,
  ): Promise<void> {
    await connectToDatabase();
    await this.model
      .updateOne(
        { _id: templateId, userId, deletedAt: null },
        { $set: { 'recurrenceRule.nextRunAt': nextRunAt } },
        { session },
      )
      .exec();
  }
}

export const incomeRepository = new IncomeRepository();
