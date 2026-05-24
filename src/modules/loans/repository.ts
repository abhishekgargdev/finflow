import mongoose, { type ClientSession, type QueryFilter } from 'mongoose';
import type { LoanDirection, LoanStatus } from '@/constants/loans';
import { BaseRepository } from '@/lib/base-repository';
import { connectToDatabase } from '@/lib/mongoose';
import {
  LoanModel,
  LoanNotificationModel,
  LoanPaymentModel,
  type LoanDocument,
  type LoanNotificationDocument,
  type LoanPaymentDocument,
} from '@/modules/loans/model';
import { normalizeCounterpartyKey } from '@/modules/loans/calculations';

function escapeRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class LoanRepository extends BaseRepository<LoanDocument> {
  constructor() {
    super(LoanModel, {
      allowedSortFields: ['dueDate', 'startDate', 'principal', 'createdAt'],
      defaultSortField: 'dueDate',
    });
  }

  async findAllForUser(
    userId: string,
    filters: {
      direction?: LoanDirection;
      status?: LoanStatus;
      person?: string;
      search?: string;
    } = {},
    limit = 500,
  ): Promise<LoanDocument[]> {
    await connectToDatabase();
    const query: QueryFilter<LoanDocument> = {
      userId,
      deletedAt: null,
    };

    if (filters.direction) {
      query.direction = filters.direction;
    }
    if (filters.status) {
      query.status = filters.status;
    }
    if (filters.person && filters.person.trim().length > 0) {
      query['counterparty.normalizedName'] = normalizeCounterpartyKey(filters.person);
    }
    if (filters.search && filters.search.trim().length > 0) {
      const rx = { $regex: escapeRegex(filters.search.trim()), $options: 'i' };
      query.$or = [
        { 'counterparty.name': rx },
        { 'counterparty.email': rx },
        { 'counterparty.phone': rx },
        { notes: rx },
      ];
    }

    return LoanModel.find(query)
      .sort({ dueDate: 1, createdAt: -1 })
      .limit(limit)
      .lean<LoanDocument[]>()
      .exec();
  }

  async findOpenLoansPastDue(asOf: Date, limit = 500): Promise<LoanDocument[]> {
    await connectToDatabase();
    return LoanModel.find({
      deletedAt: null,
      status: { $ne: 'closed' },
      dueDate: { $ne: null, $lt: asOf },
    })
      .sort({ dueDate: 1 })
      .limit(limit)
      .lean<LoanDocument[]>()
      .exec();
  }

  async updateStatus(
    userId: string,
    loanId: string,
    status: LoanStatus,
    extra: Partial<Pick<LoanDocument, 'lastOverdueNotifiedAt'>> = {},
    session?: ClientSession,
  ): Promise<LoanDocument | null> {
    if (!mongoose.Types.ObjectId.isValid(loanId)) return null;
    await connectToDatabase();
    return LoanModel.findOneAndUpdate(
      { _id: loanId, userId, deletedAt: null },
      { $set: { status, ...extra } },
      { new: true, session },
    )
      .lean<LoanDocument | null>()
      .exec();
  }
}

export class LoanPaymentRepository {
  async findByLoanIds(
    userId: string,
    loanIds: readonly string[],
    session?: ClientSession,
  ): Promise<LoanPaymentDocument[]> {
    if (loanIds.length === 0) return [];
    await connectToDatabase();
    const query = LoanPaymentModel.find({
      userId,
      loanId: { $in: [...loanIds] },
      deletedAt: null,
    })
      .sort({ date: -1, createdAt: -1 })
      .limit(5000)
      .lean<LoanPaymentDocument[]>();
    if (session) query.session(session);
    return query.exec();
  }

  async findByLoanIdsGlobal(loanIds: readonly string[]): Promise<LoanPaymentDocument[]> {
    if (loanIds.length === 0) return [];
    await connectToDatabase();
    return LoanPaymentModel.find({
      loanId: { $in: [...loanIds] },
      deletedAt: null,
    })
      .sort({ date: -1 })
      .limit(5000)
      .lean<LoanPaymentDocument[]>()
      .exec();
  }

  async findById(
    userId: string,
    loanId: string,
    paymentId: string,
    session?: ClientSession,
  ): Promise<LoanPaymentDocument | null> {
    if (!mongoose.Types.ObjectId.isValid(paymentId)) return null;
    await connectToDatabase();
    const query = LoanPaymentModel.findOne({
      _id: paymentId,
      userId,
      loanId,
      deletedAt: null,
    }).lean<LoanPaymentDocument | null>();
    if (session) query.session(session);
    return query.exec();
  }

  async create(
    payload: Omit<LoanPaymentDocument, '_id' | 'createdAt' | 'updatedAt' | 'deletedAt'>,
    session?: ClientSession,
  ): Promise<LoanPaymentDocument> {
    await connectToDatabase();
    const [created] = await LoanPaymentModel.create([{ ...payload, deletedAt: null }], { session });
    return created.toObject() as LoanPaymentDocument;
  }

  async softDelete(
    userId: string,
    loanId: string,
    paymentId: string,
    session?: ClientSession,
  ): Promise<boolean> {
    if (!mongoose.Types.ObjectId.isValid(paymentId)) return false;
    await connectToDatabase();
    const res = await LoanPaymentModel.updateOne(
      { _id: paymentId, userId, loanId, deletedAt: null },
      { $set: { deletedAt: new Date() } },
      { session },
    ).exec();
    return res.modifiedCount > 0;
  }
}

export class LoanNotificationRepository {
  async findUnreadByUser(userId: string, limit = 20): Promise<LoanNotificationDocument[]> {
    await connectToDatabase();
    return LoanNotificationModel.find({ userId, isRead: false })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean<LoanNotificationDocument[]>()
      .exec();
  }

  async createIdempotent(
    payload: Omit<LoanNotificationDocument, '_id' | 'createdAt' | 'updatedAt'>,
  ): Promise<{ created: boolean; doc: LoanNotificationDocument | null }> {
    await connectToDatabase();
    try {
      const [doc] = await LoanNotificationModel.create([payload]);
      return { created: true, doc: doc.toObject() as LoanNotificationDocument };
    } catch (error) {
      const code = (error as { code?: number })?.code;
      if (code === 11000) {
        return { created: false, doc: null };
      }
      throw error;
    }
  }

  async markRead(
    userId: string,
    options: { notificationId?: string; markAll?: boolean },
  ): Promise<number> {
    await connectToDatabase();
    if (options.markAll) {
      const res = await LoanNotificationModel.updateMany(
        { userId, isRead: false },
        { $set: { isRead: true } },
      ).exec();
      return res.modifiedCount ?? 0;
    }
    if (!options.notificationId || !mongoose.Types.ObjectId.isValid(options.notificationId)) {
      return 0;
    }
    const res = await LoanNotificationModel.updateOne(
      { _id: options.notificationId, userId, isRead: false },
      { $set: { isRead: true } },
    ).exec();
    return res.modifiedCount ?? 0;
  }
}

export const loanRepository = new LoanRepository();
export const loanPaymentRepository = new LoanPaymentRepository();
export const loanNotificationRepository = new LoanNotificationRepository();
