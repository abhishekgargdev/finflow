import mongoose from 'mongoose';
import { NET_WORTH_LIMITS } from '@/constants/networth';
import { BaseRepository } from '@/lib/base-repository';
import { connectToDatabase } from '@/lib/mongoose';
import {
  AssetModel,
  LiabilityModel,
  NetWorthSnapshotModel,
  type AssetDocument,
  type AssetValuationEntryRecord,
  type LiabilityDocument,
  type NetWorthSnapshotAssetSlice,
  type NetWorthSnapshotDocument,
} from './model';

function isValidObjectId(id: string): boolean {
  return mongoose.Types.ObjectId.isValid(id);
}

export class AssetRepository extends BaseRepository<AssetDocument> {
  constructor() {
    super(AssetModel, {
      allowedSortFields: [
        'currentValue',
        'purchaseValue',
        'purchaseDate',
        'name',
        'lastValuedAt',
        'createdAt',
      ],
      defaultSortField: 'currentValue',
    });
  }

  async findByValidId(
    userId: string,
    id: string,
    includeDeleted = false,
  ): Promise<AssetDocument | null> {
    if (!isValidObjectId(id)) return null;
    return this.findById(userId, id, { includeDeleted });
  }

  async findAllActive(userId: string): Promise<AssetDocument[]> {
    await connectToDatabase();
    return this.model
      .find({ userId, deletedAt: null })
      .sort({ currentValue: -1 })
      .lean<AssetDocument[]>()
      .exec();
  }

  async appendValuation(
    userId: string,
    id: string,
    entry: AssetValuationEntryRecord,
  ): Promise<AssetDocument | null> {
    if (!isValidObjectId(id)) return null;
    await connectToDatabase();
    return this.model
      .findOneAndUpdate(
        { _id: id, userId, deletedAt: null },
        {
          $set: {
            currentValue: entry.valueMinor,
            lastValuedAt: entry.valuedAt,
          },
          $push: {
            valuationHistory: {
              $each: [entry],
              $slice: -NET_WORTH_LIMITS.MAX_VALUATION_HISTORY_ENTRIES,
            },
          },
        },
        { new: true, runValidators: true },
      )
      .lean<AssetDocument>()
      .exec();
  }

  async findDueForValuationReminder(cutoffDate: Date, limit = 200): Promise<AssetDocument[]> {
    await connectToDatabase();
    return this.model
      .find({
        deletedAt: null,
        aiValuationReminderEnabled: true,
        lastValuedAt: { $lte: cutoffDate },
        $or: [
          { lastValuationReminderAt: null },
          { lastValuationReminderAt: { $lte: cutoffDate } },
        ],
      })
      .sort({ lastValuedAt: 1 })
      .limit(limit)
      .lean<AssetDocument[]>()
      .exec();
  }

  async markValuationReminderSent(userId: string, id: string, sentAt: Date): Promise<void> {
    if (!isValidObjectId(id)) return;
    await connectToDatabase();
    await this.model
      .updateOne(
        { _id: id, userId, deletedAt: null },
        { $set: { lastValuationReminderAt: sentAt } },
      )
      .exec();
  }
}

export class LiabilityRepository extends BaseRepository<LiabilityDocument> {
  constructor() {
    super(LiabilityModel, {
      allowedSortFields: ['outstanding', 'emi', 'interestRate', 'name', 'createdAt'],
      defaultSortField: 'outstanding',
    });
  }

  async findByValidId(
    userId: string,
    id: string,
    includeDeleted = false,
  ): Promise<LiabilityDocument | null> {
    if (!isValidObjectId(id)) return null;
    return this.findById(userId, id, { includeDeleted });
  }

  async findAllActive(userId: string): Promise<LiabilityDocument[]> {
    await connectToDatabase();
    return this.model
      .find({ userId, deletedAt: null })
      .sort({ outstanding: -1 })
      .lean<LiabilityDocument[]>()
      .exec();
  }
}

export class NetWorthSnapshotRepository extends BaseRepository<NetWorthSnapshotDocument> {
  constructor() {
    super(NetWorthSnapshotModel, {
      allowedSortFields: ['snapshotDate', 'monthKey', 'netWorthMinor'],
      defaultSortField: 'snapshotDate',
    });
  }

  async findHistory(
    userId: string,
    limit: number = NET_WORTH_LIMITS.MAX_HISTORY_MONTHS,
  ): Promise<NetWorthSnapshotDocument[]> {
    await connectToDatabase();
    const docs = await this.model
      .find({ userId, deletedAt: null })
      .sort({ monthKey: -1 })
      .limit(Math.max(1, Math.min(NET_WORTH_LIMITS.MAX_HISTORY_MONTHS, limit)))
      .lean<NetWorthSnapshotDocument[]>()
      .exec();
    return docs.reverse();
  }

  async findLatestBeforeMonth(
    userId: string,
    monthKey: string,
  ): Promise<NetWorthSnapshotDocument | null> {
    await connectToDatabase();
    return this.model
      .findOne({ userId, deletedAt: null, monthKey: { $lt: monthKey } })
      .sort({ monthKey: -1 })
      .lean<NetWorthSnapshotDocument>()
      .exec();
  }

  async upsertMonthlySnapshot(payload: {
    userId: string;
    monthKey: string;
    snapshotDate: Date;
    currency: NetWorthSnapshotDocument['currency'];
    accountsMinor: number;
    creditCardDebtMinor: number;
    investmentsMinor: number;
    assetsMinor: number;
    liabilitiesMinor: number;
    borrowedLoansMinor: number;
    totalAssetsMinor: number;
    totalLiabilitiesMinor: number;
    netWorthMinor: number;
    assetBreakdown: NetWorthSnapshotAssetSlice[];
    source: NetWorthSnapshotDocument['source'];
  }): Promise<{ doc: NetWorthSnapshotDocument; created: boolean }> {
    await connectToDatabase();
    const existing = await this.model
      .findOne({ userId: payload.userId, monthKey: payload.monthKey })
      .select('_id')
      .lean()
      .exec();

    const doc = await this.model
      .findOneAndUpdate(
        { userId: payload.userId, monthKey: payload.monthKey },
        {
          $set: {
            snapshotDate: payload.snapshotDate,
            currency: payload.currency,
            accountsMinor: payload.accountsMinor,
            creditCardDebtMinor: payload.creditCardDebtMinor,
            investmentsMinor: payload.investmentsMinor,
            assetsMinor: payload.assetsMinor,
            liabilitiesMinor: payload.liabilitiesMinor,
            borrowedLoansMinor: payload.borrowedLoansMinor,
            totalAssetsMinor: payload.totalAssetsMinor,
            totalLiabilitiesMinor: payload.totalLiabilitiesMinor,
            netWorthMinor: payload.netWorthMinor,
            assetBreakdown: payload.assetBreakdown,
            source: payload.source,
            deletedAt: null,
          },
        },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
      )
      .lean<NetWorthSnapshotDocument>()
      .exec();

    return {
      doc: doc as NetWorthSnapshotDocument,
      created: !existing,
    };
  }
}

export const assetRepository = new AssetRepository();
export const liabilityRepository = new LiabilityRepository();
export const netWorthSnapshotRepository = new NetWorthSnapshotRepository();
