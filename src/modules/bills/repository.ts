import type { ClientSession, QueryFilter } from 'mongoose';
import type { BillFrequency, BillPaymentStatus, BillStatus, BillType } from '@/constants/bills';
import { BaseRepository } from '@/lib/base-repository';
import {
  BillModel,
  BillPaymentModel,
  type BillDocument,
  type BillPaymentDocument,
} from './model';

export interface BillListFilter {
  type?: BillType;
  status?: BillStatus;
  frequency?: BillFrequency;
  search?: string;
}

export class BillRepository extends BaseRepository<BillDocument> {
  constructor() {
    super(BillModel);
  }

  /**
   * Lists all non-deleted bills for a user matching optional filters.
   */
  public async findAllByUser(
    userId: string,
    filter: BillListFilter = {},
  ): Promise<BillDocument[]> {
    const query: QueryFilter<BillDocument> = {
      userId,
      deletedAt: null,
    };

    if (filter.type) query.type = filter.type;
    if (filter.status) query.status = filter.status;
    if (filter.frequency) query.frequency = filter.frequency;
    if (filter.search) {
      const escaped = filter.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { name: { $regex: escaped, $options: 'i' } },
        { provider: { $regex: escaped, $options: 'i' } },
        { notes: { $regex: escaped, $options: 'i' } },
      ];
    }

    return this.model
      .find(query)
      .sort({ createdAt: -1 })
      .lean<BillDocument[]>()
      .exec();
  }

  /**
   * Finds all active bills across users for the daily reminder cron job.
   */
  public async findActiveForCron(limit = 1000): Promise<BillDocument[]> {
    return this.model
      .find({
        deletedAt: null,
        status: 'active',
      })
      .limit(limit)
      .lean<BillDocument[]>()
      .exec();
  }

  /**
   * Finds a soft-deleted bill for Undo restore.
   */
  public async findDeletedById(userId: string, billId: string): Promise<BillDocument | null> {
    return this.model
      .findOne({ _id: billId, userId, deletedAt: { $ne: null } })
      .lean<BillDocument | null>()
      .exec();
  }

  /**
   * Restores a soft-deleted bill.
   */
  public async restoreById(userId: string, billId: string): Promise<BillDocument | null> {
    return this.model
      .findOneAndUpdate(
        { _id: billId, userId, deletedAt: { $ne: null } },
        { $set: { deletedAt: null } },
        { new: true },
      )
      .lean<BillDocument | null>()
      .exec();
  }
}

export class BillPaymentRepository extends BaseRepository<BillPaymentDocument> {
  constructor() {
    super(BillPaymentModel);
  }

  public async findByBillIds(
    userId: string,
    billIds: readonly string[],
    since?: Date,
  ): Promise<BillPaymentDocument[]> {
    if (billIds.length === 0) return [];
    const query: QueryFilter<BillPaymentDocument> = {
      userId,
      billId: { $in: [...billIds] },
      deletedAt: null,
    };
    if (since) {
      query.dueDate = { $gte: since };
    }
    return this.model
      .find(query)
      .sort({ dueDate: -1 })
      .lean<BillPaymentDocument[]>()
      .exec();
  }

  public async findByBillAndCycle(
    userId: string,
    billId: string,
    dueDateKey: string,
    session?: ClientSession,
  ): Promise<BillPaymentDocument | null> {
    const query = this.model
      .findOne({ userId, billId, dueDateKey, deletedAt: null })
      .lean<BillPaymentDocument | null>();
    if (session) query.session(session);
    return query.exec();
  }

  public async upsertCycleStatus(
    params: {
      userId: string;
      billId: string;
      dueDate: Date;
      dueDateKey: string;
      amount: number;
      currency: BillPaymentDocument['currency'];
      status: BillPaymentStatus;
      paidDate?: Date | null;
      expenseId?: string | null;
      snoozedUntil?: Date | null;
      notes?: string;
    },
    session?: ClientSession,
  ): Promise<BillPaymentDocument> {
    const doc = await this.model
      .findOneAndUpdate(
        {
          userId: params.userId,
          billId: params.billId,
          dueDateKey: params.dueDateKey,
          deletedAt: null,
        },
        {
          $set: {
            dueDate: params.dueDate,
            amount: params.amount,
            currency: params.currency,
            status: params.status,
            paidDate: params.paidDate ?? null,
            expenseId: params.expenseId ?? null,
            snoozedUntil: params.snoozedUntil ?? null,
            notes: params.notes ?? '',
          },
          $setOnInsert: {
            userId: params.userId,
            billId: params.billId,
            dueDateKey: params.dueDateKey,
            deletedAt: null,
          },
        },
        {
          upsert: true,
          new: true,
          setDefaultsOnInsert: true,
          ...(session ? { session } : {}),
        },
      )
      .lean<BillPaymentDocument>()
      .exec();

    return doc;
  }
}

export const billRepository = new BillRepository();
export const billPaymentRepository = new BillPaymentRepository();
