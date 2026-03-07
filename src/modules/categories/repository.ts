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
    return this.model.findOne(filter).session(session ?? null).lean<CategoryDocument>().exec();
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

  async countChildren(
    userId: string,
    parentId: string,
    session?: ClientSession,
  ): Promise<number> {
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

  async findExistingNormalizedKeys(
    userId: string,
    session?: ClientSession,
  ): Promise<Set<string>> {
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
   * Counts active transactions referencing a category in the shared transactions collection.
   */
  async countTransactionsForCategory(
    userId: string,
    categoryId: string,
    session?: ClientSession,
  ): Promise<number> {
    await connectToDatabase();
    const collection = mongoose.connection.collection('transactions');
    return collection.countDocuments(
      { userId, categoryId, deletedAt: null },
      session ? { session } : undefined,
    );
  }

  /**
   * Re-assigns all active transactions from sourceCategoryId to targetCategoryId atomically.
   */
  async reassignTransactions(
    userId: string,
    sourceCategoryId: string,
    targetCategoryId: string,
    session?: ClientSession,
  ): Promise<number> {
    await connectToDatabase();
    const collection = mongoose.connection.collection('transactions');
    const result = await collection.updateMany(
      { userId, categoryId: sourceCategoryId, deletedAt: null },
      { $set: { categoryId: targetCategoryId, updatedAt: new Date() } },
      session ? { session } : undefined,
    );
    return result.modifiedCount ?? 0;
  }

  /**
   * Aggregates current-month transaction totals per categoryId from real DB records.
   */
  async aggregateMonthlySpend(
    userId: string,
    startUtc: Date,
    endUtc: Date,
  ): Promise<Map<string, MonthlyCategoryAggregate>> {
    await connectToDatabase();
    const collection = mongoose.connection.collection('transactions');
    const rows = await collection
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
      .toArray();

    const totals = new Map<string, MonthlyCategoryAggregate>();
    for (const row of rows) {
      if (typeof row._id === 'string' && row._id.length > 0) {
        totals.set(row._id, {
          spentMinor: Math.trunc(row.spentMinor ?? 0),
          transactionCount: Math.trunc(row.transactionCount ?? 0),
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
    return this.model.findOne(filter).session(session ?? null).lean<TagDocument>().exec();
  }

  async detachTagFromTransactions(
    userId: string,
    tagId: string,
    session?: ClientSession,
  ): Promise<void> {
    await connectToDatabase();
    const collection = mongoose.connection.collection<{
      userId: string;
      tagIds: string[];
      deletedAt: Date | null;
    }>('transactions');
    await collection.updateMany(
      { userId, tagIds: tagId, deletedAt: null },
      { $pull: { tagIds: tagId } },
      session ? { session } : undefined,
    );
  }
}

export const categoryRepository = new CategoryRepository();
export const tagRepository = new TagRepository();
