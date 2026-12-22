import { BaseRepository } from '@/lib/base-repository';
import { connectToDatabase } from '@/lib/mongoose';
import {
  AccountDeletionRequestModel,
  ConsentRecordModel,
  type AccountDeletionRequestDocument,
  type ConsentRecordDocument,
} from './model';

class ConsentRepository {
  async create(
    userId: string,
    payload: {
      documentType: ConsentRecordDocument['documentType'];
      version: string;
      accepted: boolean;
      preferences: ConsentRecordDocument['preferences'];
      ipHash: string | null;
      userAgent: string | null;
    },
  ): Promise<ConsentRecordDocument> {
    await connectToDatabase();
    const doc = await ConsentRecordModel.create({
      ...payload,
      userId,
      deletedAt: null,
    });
    return doc.toObject();
  }

  async findLatestByUser(userId: string): Promise<ConsentRecordDocument[]> {
    await connectToDatabase();
    return ConsentRecordModel.find({ userId, deletedAt: null })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean<ConsentRecordDocument[]>()
      .exec();
  }
}

class AccountDeletionRepository extends BaseRepository<AccountDeletionRequestDocument> {
  constructor() {
    super(AccountDeletionRequestModel, {
      allowedSortFields: ['createdAt', 'scheduledPurgeAt'],
      defaultSortField: 'createdAt',
    });
  }

  async findPendingByUser(userId: string): Promise<AccountDeletionRequestDocument | null> {
    await connectToDatabase();
    return this.model
      .findOne({ userId, cancelledAt: null, purgedAt: null, deletedAt: null })
      .sort({ createdAt: -1 })
      .lean<AccountDeletionRequestDocument>()
      .exec();
  }

  async findPendingByTokenHash(tokenHash: string): Promise<AccountDeletionRequestDocument | null> {
    await connectToDatabase();
    return this.model
      .findOne({ cancelTokenHash: tokenHash, cancelledAt: null, purgedAt: null, deletedAt: null })
      .lean<AccountDeletionRequestDocument>()
      .exec();
  }

  async findDueForPurge(now: Date = new Date()): Promise<AccountDeletionRequestDocument[]> {
    await connectToDatabase();
    return this.model
      .find({
        scheduledPurgeAt: { $lte: now },
        cancelledAt: null,
        purgedAt: null,
        deletedAt: null,
      })
      .limit(50)
      .lean<AccountDeletionRequestDocument[]>()
      .exec();
  }

  async markCancelled(id: string, cancelledAt: Date): Promise<void> {
    await connectToDatabase();
    await this.model.updateOne({ _id: id }, { $set: { cancelledAt } }).exec();
  }

  async markPurged(id: string, purgedAt: Date): Promise<void> {
    await connectToDatabase();
    await this.model.updateOne({ _id: id }, { $set: { purgedAt } }).exec();
  }
}

export const consentRepository = new ConsentRepository();
export const accountDeletionRepository = new AccountDeletionRepository();
