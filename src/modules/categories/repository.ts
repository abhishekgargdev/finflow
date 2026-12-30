import mongoose, { type ClientSession, type QueryFilter } from 'mongoose';
import type { CategoryType } from '@/constants/categories';
import { BaseRepository } from '@/lib/base-repository';
import { connectToDatabase } from '@/lib/mongoose';
import type { MonthlyCategoryAggregate } from '@/modules/categories/calculations';
import {
  CategoryModel,
  TagModel,
  type CategoryDocument,
  type TagDocument,
} from '@/modules/categories/model';

const MAX_TREE_CATEGORIES = 500;

export class CategoryRepository extends BaseRepository<CategoryDocument> {
  constructor() {
    super(CategoryModel, {
      allowedSortFields: ['sortOrder', 'name', 'budget'],
      defaultSortField: 'sortOrder',
    });
  }

  async findByNormalizedName(
    userId: string,
    type: CategoryType,
    normalizedName: string,
    excludeId?: string,
    session?: ClientSession,
  ): Promise<CategoryDocument | null> {
    await connectToDatabase();
    const filter: QueryFilter<CategoryDocument> = {
      userId,
      type,
      normalizedName,
      deletedAt: null,
      ...(excludeId ? { _id: { $ne: excludeId } } : {}),
    };
    return this.model
      .findOne(filter)
      .session(session ?? null)
      .lean<CategoryDocument>()
      .exec();
  }

  async findAllForTree(
    userId: string,
    options: { type?: CategoryType; includeArchived?: boolean; session?: ClientSession } = {},
  ): Promise<CategoryDocument[]> {
    await connectToDatabase();
    const filter: QueryFilter<CategoryDocument> = {
      userId,
      deletedAt: null,
      ...(options.type ? { type: options.type } : {}),
      ...(options.includeArchived ? {} : { isArchived: false }),
    };

    return this.model
      .find(filter)
      .sort({ sortOrder: 1, name: 1 })
      .limit(MAX_TREE_CATEGORIES)
      .session(options.session ?? null)
      .lean<CategoryDocument[]>()
      .exec();
  }

  async countChildren(userId: string, parentId: string, session?: ClientSession): Promise<number> {
    await connectToDatabase();
    return this.model
      .countDocuments({
        userId,
        parentId,
        deletedAt: null,
      })
      .session(session ?? null)
      .exec();
  }

  async reparentChildren(
    userId: string,
    fromParentId: string,
    toParentId: string | null,
    session?: ClientSession,
  ): Promise<number> {
    await connectToDatabase();
    const result = await this.model
      .updateMany(
        { userId, parentId: fromParentId, deletedAt: null },
        { $set: { parentId: toParentId } },
        { session },
      )
      .exec();
    return result.modifiedCount ?? 0;
  }

  async getNextSortOrder(
    userId: string,
    type: CategoryType,
    session?: ClientSession,
  ): Promise<number> {
    await connectToDatabase();
    const last = await this.model
      .findOne({ userId, type, deletedAt: null })
      .sort({ sortOrder: -1 })
      .select({ sortOrder: 1 })
      .session(session ?? null)
      .lean<{ sortOrder?: number }>()
      .exec();

    return typeof last?.sortOrder === 'number' ? last.sortOrder + 1 : 1;
  }

  async findExistingNormalizedKeys(userId: string, session?: ClientSession): Promise<Set<string>> {
    await connectToDatabase();
    const existing = await this.model
      .find({ userId, deletedAt: null })
      .select({ type: 1, normalizedName: 1 })
      .session(session ?? null)
      .lean<Array<{ type: CategoryType; normalizedName: string }>>()
      .exec();

    return new Set(existing.map((doc) => `${doc.type}:${doc.normalizedName}`));
  }

  async insertManySeed(
    docs: Array<Omit<CategoryDocument, '_id' | 'createdAt' | 'updatedAt'>>,
    session?: ClientSession,
  ): Promise<number> {
    if (docs.length === 0) return 0;
    await connectToDatabase();
    const inserted = await this.model.insertMany(docs, {
      ordered: false,
      ...(session ? { session } : {}),
    });
    return inserted.length;
  }

  /**
   * Counts active records referencing a category across expenses, incomes, and legacy transactions.
   */
  async countTransactionsForCategory(
    userId: string,
    categoryId: string,
    session?: ClientSession,
  ): Promise<number> {
    await connectToDatabase();
    const opts = session ? { session } : undefined;
    const txCollection = mongoose.connection.collection('transactions');
    const expenseCollection = mongoose.connection.collection('expenses');
    const incomeCollection = mongoose.connection.collection('incomes');

    const [txCount, expenseCount, incomeCount] = await Promise.all([
      txCollection.countDocuments({ userId, categoryId, deletedAt: null }, opts),
      expenseCollection.countDocuments(
        {
          userId,
          deletedAt: null,
          $or: [{ categoryId }, { subCategoryId: categoryId }],
        },
        opts,
      ),
      incomeCollection.countDocuments({ userId, categoryId, deletedAt: null }, opts),
    ]);

    return txCount + expenseCount + incomeCount;
  }

  /**
   * Re-assigns all active expenses, incomes, and legacy transactions from sourceCategoryId to targetCategoryId atomically.
   */
  async reassignTransactions(
    userId: string,
    sourceCategoryId: string,
    targetCategoryId: string,
    session?: ClientSession,
  ): Promise<number> {
    await connectToDatabase();
    const opts = session ? { session } : undefined;
    const now = new Date();
    const txCollection = mongoose.connection.collection('transactions');
    const expenseCollection = mongoose.connection.collection('expenses');
    const incomeCollection = mongoose.connection.collection('incomes');

    const [txRes, expCatRes, expSubRes, incRes] = await Promise.all([
      txCollection.updateMany(
        { userId, categoryId: sourceCategoryId, deletedAt: null },
        { $set: { categoryId: targetCategoryId, updatedAt: now } },
        opts,
      ),
      expenseCollection.updateMany(
        { userId, categoryId: sourceCategoryId, deletedAt: null },
        { $set: { categoryId: targetCategoryId, updatedAt: now } },
        opts,
      ),
      expenseCollection.updateMany(
        { userId, subCategoryId: sourceCategoryId, deletedAt: null },
        { $set: { subCategoryId: targetCategoryId, updatedAt: now } },
        opts,
      ),
      incomeCollection.updateMany(
        { userId, categoryId: sourceCategoryId, deletedAt: null },
        { $set: { categoryId: targetCategoryId, updatedAt: now } },
        opts,
      ),
    ]);

    return (
      (txRes.modifiedCount ?? 0) +
      (expCatRes.modifiedCount ?? 0) +
      (expSubRes.modifiedCount ?? 0) +
      (incRes.modifiedCount ?? 0)
    );
  }

  /**
   * Aggregates current-month totals per categoryId across expenses, incomes, and legacy transactions.
   * Attributes expenses with a subCategoryId to the child category so parent rollups never double-count.
   */
  async aggregateMonthlySpend(
    userId: string,
    startUtc: Date,
    endUtc: Date,
  ): Promise<Map<string, MonthlyCategoryAggregate>> {
    await connectToDatabase();
    const txCollection = mongoose.connection.collection('transactions');
    const expenseCollection = mongoose.connection.collection('expenses');
    const incomeCollection = mongoose.connection.collection('incomes');

    const [txRows, expenseRows, incomeRows] = await Promise.all([
      txCollection
        .aggregate<{ _id: string; spentMinor: number; transactionCount: number }>([
          {
            $match: {
              userId,
              deletedAt: null,
              occurredAt: { $gte: startUtc, $lt: endUtc },
            },
          },
          {
            $group: {
              _id: '$categoryId',
              spentMinor: {
                $sum: {
                  $abs: {
                    $ifNull: ['$amountMinor', { $ifNull: ['$amount', 0] }],
                  },
                },
              },
              transactionCount: { $sum: 1 },
            },
          },
        ])
        .toArray(),
      expenseCollection
        .aggregate<{ _id: string; spentMinor: number; transactionCount: number }>([
          {
            $match: {
              userId,
              deletedAt: null,
              date: { $gte: startUtc, $lt: endUtc },
            },
          },
          {
            $group: {
              _id: { $ifNull: ['$subCategoryId', '$categoryId'] },
              spentMinor: { $sum: { $abs: '$amount' } },
              transactionCount: { $sum: 1 },
            },
          },
        ])
        .toArray(),
      incomeCollection
        .aggregate<{ _id: string; spentMinor: number; transactionCount: number }>([
          {
            $match: {
              userId,
              deletedAt: null,
              status: { $in: ['received', null] },
              date: { $gte: startUtc, $lt: endUtc },
            },
          },
          {
            $group: {
              _id: '$categoryId',
              spentMinor: { $sum: { $abs: '$amount' } },
              transactionCount: { $sum: 1 },
            },
          },
        ])
        .toArray(),
    ]);

    const totals = new Map<string, MonthlyCategoryAggregate>();
    for (const row of [...txRows, ...expenseRows, ...incomeRows]) {
      if (typeof row._id === 'string' && row._id.length > 0) {
        const existing = totals.get(row._id) ?? { spentMinor: 0, transactionCount: 0 };
        totals.set(row._id, {
          spentMinor: existing.spentMinor + Math.trunc(row.spentMinor ?? 0),
          transactionCount: existing.transactionCount + Math.trunc(row.transactionCount ?? 0),
        });
      }
    }
    return totals;
  }
}

export class TagRepository extends BaseRepository<TagDocument> {
  constructor() {
    super(TagModel, {
      allowedSortFields: ['name'],
      defaultSortField: 'name',
    });
  }

  async findByNormalizedName(
    userId: string,
    normalizedName: string,
    excludeId?: string,
    session?: ClientSession,
  ): Promise<TagDocument | null> {
    await connectToDatabase();
    const filter: QueryFilter<TagDocument> = {
      userId,
      normalizedName,
      deletedAt: null,
      ...(excludeId ? { _id: { $ne: excludeId } } : {}),
    };
    return this.model
      .findOne(filter)
      .session(session ?? null)
      .lean<TagDocument>()
      .exec();
  }

  async detachTagFromTransactions(
    userId: string,
    tagId: string,
    session?: ClientSession,
    tagName?: string,
  ): Promise<void> {
    await connectToDatabase();
    const opts = session ? { session } : undefined;
    const txCollection = mongoose.connection.collection<{
      userId: string;
      tagIds: string[];
      deletedAt: Date | null;
    }>('transactions');
    const ops: Array<Promise<unknown>> = [
      txCollection.updateMany(
        { userId, tagIds: tagId, deletedAt: null },
        { $pull: { tagIds: tagId } },
        opts,
      ),
    ];

    if (tagName && tagName.trim().length > 0) {
      const normalized = tagName.trim().toLowerCase();
      const candidates = Array.from(new Set([tagName.trim(), normalized]));
      const expenseCollection = mongoose.connection.collection<{
        userId: string;
        tags: string[];
        deletedAt: Date | null;
      }>('expenses');
      const incomeCollection = mongoose.connection.collection<{
        userId: string;
        tags: string[];
        deletedAt: Date | null;
      }>('incomes');
      ops.push(
        expenseCollection.updateMany(
          { userId, tags: { $in: candidates }, deletedAt: null },
          { $pull: { tags: { $in: candidates } } },
          opts,
        ),
        incomeCollection.updateMany(
          { userId, tags: { $in: candidates }, deletedAt: null },
          { $pull: { tags: { $in: candidates } } },
          opts,
        ),
      );
    }

    await Promise.all(ops);
  }
}

export const categoryRepository = new CategoryRepository();
export const tagRepository = new TagRepository();
