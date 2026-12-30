import type { ClientSession, QueryFilter } from 'mongoose';
import type { AssetType, InvestmentTransactionType } from '@/constants/investments';
import { BaseRepository } from '@/lib/base-repository';
import { connectToDatabase } from '@/lib/mongoose';
import {
  HoldingModel,
  InvestmentAlertModel,
  InvestmentTransactionModel,
  WatchlistModel,
  type HoldingDocument,
  type InvestmentAlertDocument,
  type InvestmentTransactionDocument,
  type WatchlistDocument,
  type WatchlistSymbolSubdoc,
} from '@/modules/investments/model';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

class HoldingRepository extends BaseRepository<HoldingDocument> {
  constructor() {
    super(HoldingModel);
  }

  async findAllForUser(
    userId: string,
    filters?: { assetType?: AssetType; search?: string },
  ): Promise<HoldingDocument[]> {
    await connectToDatabase();
    const filter: QueryFilter<HoldingDocument> = {
      userId,
      deletedAt: null,
    };

    if (filters?.assetType) {
      filter.assetType = filters.assetType;
    }

    if (filters?.search && filters.search.trim().length > 0) {
      const regex = new RegExp(escapeRegex(filters.search.trim()), 'i');
      filter.$or = [{ symbol: regex }, { name: regex }, { exchange: regex }, { notes: regex }];
    }

    return this.model
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(500)
      .lean<HoldingDocument[]>()
      .exec();
  }

  async findAllActiveAcrossUsers(limit = 500): Promise<HoldingDocument[]> {
    await connectToDatabase();
    return this.model
      .find({ deletedAt: null })
      .sort({ updatedAt: -1 })
      .limit(limit)
      .lean<HoldingDocument[]>()
      .exec();
  }

  async updateDerivedCostBasis(
    userId: string,
    holdingId: string,
    quantity: number,
    avgBuyPrice: number,
    session?: ClientSession,
  ): Promise<void> {
    await connectToDatabase();
    await this.model
      .updateOne(
        { _id: holdingId, userId, deletedAt: null },
        { $set: { quantity, avgBuyPrice: Math.trunc(avgBuyPrice) } },
        { session },
      )
      .exec();
  }

  async updateSipNextRun(
    userId: string,
    holdingId: string,
    nextRunAt: Date,
    session?: ClientSession,
  ): Promise<void> {
    await connectToDatabase();
    await this.model
      .updateOne(
        { _id: holdingId, userId, deletedAt: null, 'sip.active': true },
        { $set: { 'sip.nextRunAt': nextRunAt } },
        { session },
      )
      .exec();
  }

  async markAlertTimestamp(
    holdingId: string,
    field: 'lastLossAlertAt' | 'lastSipRemindedAt',
    when: Date,
  ): Promise<void> {
    await connectToDatabase();
    await this.model.updateOne({ _id: holdingId }, { $set: { [field]: when } }).exec();
  }
}

class InvestmentTransactionRepository extends BaseRepository<InvestmentTransactionDocument> {
  constructor() {
    super(InvestmentTransactionModel);
  }

  async findByHoldingIds(
    userId: string,
    holdingIds: string[],
  ): Promise<InvestmentTransactionDocument[]> {
    if (holdingIds.length === 0) return [];
    await connectToDatabase();
    return this.model
      .find({
        userId,
        holdingId: { $in: holdingIds },
        deletedAt: null,
      })
      .sort({ date: -1, createdAt: -1 })
      .limit(5000)
      .lean<InvestmentTransactionDocument[]>()
      .exec();
  }

  async listForUser(
    userId: string,
    params: {
      holdingId?: string;
      type?: InvestmentTransactionType;
      page: number;
      limit: number;
    },
  ) {
    const filter: QueryFilter<InvestmentTransactionDocument> = {};
    if (params.holdingId) filter.holdingId = params.holdingId;
    if (params.type) filter.type = params.type;

    return this.findPaginated(userId, {
      filter,
      page: params.page,
      limit: params.limit,
      sortBy: 'date',
      sortOrder: 'desc',
    });
  }
}

class WatchlistRepository {
  async findForUser(userId: string): Promise<WatchlistDocument | null> {
    await connectToDatabase();
    return WatchlistModel.findOne({ userId, deletedAt: null }).lean<WatchlistDocument>().exec();
  }

  async addSymbol(userId: string, item: WatchlistSymbolSubdoc): Promise<WatchlistDocument> {
    await connectToDatabase();
    const existing = await WatchlistModel.findOne({ userId }).exec();
    if (!existing) {
      const created = await WatchlistModel.create({
        userId,
        symbols: [item],
        deletedAt: null,
      });
      return created.toObject();
    }

    const filtered = existing.symbols.filter(
      (s) => !(s.symbol === item.symbol && s.assetType === item.assetType),
    );
    existing.symbols = [item, ...filtered];
    existing.deletedAt = null;
    await existing.save();
    return existing.toObject();
  }

  async removeSymbol(userId: string, symbol: string): Promise<WatchlistDocument | null> {
    await connectToDatabase();
    return WatchlistModel.findOneAndUpdate(
      { userId, deletedAt: null },
      { $pull: { symbols: { symbol: symbol.toUpperCase() } } },
      { returnDocument: 'after' },
    )
      .lean<WatchlistDocument>()
      .exec();
  }
}

class InvestmentAlertRepository extends BaseRepository<InvestmentAlertDocument> {
  constructor() {
    super(InvestmentAlertModel);
  }

  async findUnread(userId: string, limit = 20): Promise<InvestmentAlertDocument[]> {
    await connectToDatabase();
    return this.model
      .find({ userId, deletedAt: null, readAt: null })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean<InvestmentAlertDocument[]>()
      .exec();
  }

  async createIdempotent(
    input: Omit<InvestmentAlertDocument, '_id' | 'createdAt' | 'updatedAt' | 'deletedAt'>,
  ): Promise<boolean> {
    await connectToDatabase();
    try {
      await this.model.create({ ...input, deletedAt: null });
      return true;
    } catch (error) {
      const code = (error as { code?: number })?.code;
      if (code === 11000) return false;
      throw error;
    }
  }

  async markRead(
    userId: string,
    options: { alertIds?: string[]; markAll?: boolean },
  ): Promise<number> {
    await connectToDatabase();
    const filter: QueryFilter<InvestmentAlertDocument> = {
      userId,
      deletedAt: null,
      readAt: null,
    };
    if (!options.markAll && options.alertIds && options.alertIds.length > 0) {
      filter._id = { $in: options.alertIds };
    }
    const res = await this.model.updateMany(filter, { $set: { readAt: new Date() } }).exec();
    return res.modifiedCount;
  }
}

export const holdingRepository = new HoldingRepository();
export const investmentTransactionRepository = new InvestmentTransactionRepository();
export const watchlistRepository = new WatchlistRepository();
export const investmentAlertRepository = new InvestmentAlertRepository();
