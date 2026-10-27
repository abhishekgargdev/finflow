import type { QueryFilter } from 'mongoose';
import { BaseRepository } from '@/lib/base-repository';
import { connectToDatabase } from '@/lib/mongoose';
import {
  ReportScheduleModel,
  ReportShareLinkModel,
  SavedReportModel,
  type ReportScheduleDocument,
  type ReportShareLinkDocument,
  type SavedReportDocument,
} from './model';

export class SavedReportRepository extends BaseRepository<SavedReportDocument> {
  constructor() {
    super(SavedReportModel, {
      allowedSortFields: ['name', 'reportType', 'isPinned', 'createdAt', 'updatedAt'],
      defaultSortField: 'updatedAt',
    });
  }

  async countActiveByUser(userId: string): Promise<number> {
    await connectToDatabase();
    return this.model.countDocuments({ userId, deletedAt: null }).exec();
  }
}

export class ReportScheduleRepository extends BaseRepository<ReportScheduleDocument> {
  constructor() {
    super(ReportScheduleModel, {
      allowedSortFields: ['name', 'frequency', 'nextRunAt', 'createdAt', 'updatedAt'],
      defaultSortField: 'createdAt',
    });
  }

  async countActiveByUser(userId: string): Promise<number> {
    await connectToDatabase();
    return this.model.countDocuments({ userId, deletedAt: null, active: true }).exec();
  }

  async listAllByUser(userId: string): Promise<ReportScheduleDocument[]> {
    await connectToDatabase();
    const filter: QueryFilter<ReportScheduleDocument> = { userId, deletedAt: null };
    return this.model.find(filter).sort({ active: -1, createdAt: -1 }).limit(25).lean<ReportScheduleDocument[]>().exec();
  }

  async findDueSchedules(asOf: Date, limit = 50): Promise<ReportScheduleDocument[]> {
    await connectToDatabase();
    return this.model
      .find({
        active: true,
        deletedAt: null,
        nextRunAt: { $lte: asOf },
      })
      .sort({ nextRunAt: 1 })
      .limit(limit)
      .lean<ReportScheduleDocument[]>()
      .exec();
  }
}

export class ReportShareLinkRepository extends BaseRepository<ReportShareLinkDocument> {
  constructor() {
    super(ReportShareLinkModel, {
      allowedSortFields: ['title', 'expiresAt', 'createdAt'],
      defaultSortField: 'createdAt',
    });
  }

  async countActiveByUser(userId: string): Promise<number> {
    await connectToDatabase();
    return this.model
      .countDocuments({
        userId,
        deletedAt: null,
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      })
      .exec();
  }

  async listByUser(userId: string): Promise<ReportShareLinkDocument[]> {
    await connectToDatabase();
    return this.model
      .find({ userId, deletedAt: null })
      .sort({ createdAt: -1 })
      .limit(25)
      .lean<ReportShareLinkDocument[]>()
      .exec();
  }

  async findActiveByTokenHash(tokenHash: string): Promise<ReportShareLinkDocument | null> {
    await connectToDatabase();
    return this.model
      .findOne({
        tokenHash,
        deletedAt: null,
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      })
      .lean<ReportShareLinkDocument>()
      .exec();
  }

  async incrementViewCount(id: string): Promise<void> {
    await connectToDatabase();
    await this.model.updateOne({ _id: id }, { $inc: { viewCount: 1 } }).exec();
  }
}

export const savedReportRepository = new SavedReportRepository();
export const reportScheduleRepository = new ReportScheduleRepository();
export const reportShareLinkRepository = new ReportShareLinkRepository();
