import type { QueryFilter } from 'mongoose';
import { DOCUMENT_LIMITS } from '@/constants/documents';
import { BaseRepository } from '@/lib/base-repository';
import { connectToDatabase } from '@/lib/mongoose';
import { DocumentModel, type FinancialDocumentRecord } from './model';
import type { ListDocumentsQuery } from './schema';

export interface DocumentVaultStats {
  totalDocuments: number;
  totalSizeBytes: number;
  expiringSoonCount: number;
  expiredCount: number;
}

class DocumentRepository extends BaseRepository<FinancialDocumentRecord> {
  constructor() {
    super(DocumentModel, {
      allowedSortFields: ['createdAt', 'updatedAt', 'title', 'expiryDate', 'file.size'],
      defaultSortField: 'createdAt',
    });
  }

  async listForUser(userId: string, query: ListDocumentsQuery) {
    const filter: QueryFilter<FinancialDocumentRecord> = {};

    if (query.type && query.type !== 'all') {
      filter.type = query.type;
    }

    if (query.tag && query.tag.trim().length > 0) {
      filter.tags = query.tag.trim().toLowerCase();
    }

    if (query.linkedType) {
      filter['linkedEntity.type'] = query.linkedType;
    }

    if (query.linkedId) {
      filter['linkedEntity.id'] = query.linkedId;
    }

    const now = new Date();
    const startOfTodayUtc = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const soonBoundary = new Date(
      startOfTodayUtc.getTime() + DOCUMENT_LIMITS.EXPIRING_SOON_DAYS * 86_400_000,
    );

    if (query.expiryFilter === 'expired') {
      filter.expiryDate = { $ne: null, $lt: startOfTodayUtc };
    } else if (query.expiryFilter === 'expiring_soon') {
      filter.expiryDate = { $gte: startOfTodayUtc, $lte: soonBoundary };
    } else if (query.expiryFilter === 'has_expiry') {
      filter.expiryDate = { $ne: null };
    }

    return this.findPaginated(userId, {
      page: query.page,
      limit: query.limit,
      search: query.search,
      searchFields: ['title', 'notes', 'tags', 'file.name'] as unknown as readonly (keyof FinancialDocumentRecord &
        string)[],
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      filter,
    });
  }

  async getVaultStats(userId: string): Promise<DocumentVaultStats> {
    await connectToDatabase();
    const now = new Date();
    const startOfTodayUtc = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const soonBoundary = new Date(
      startOfTodayUtc.getTime() + DOCUMENT_LIMITS.EXPIRING_SOON_DAYS * 86_400_000,
    );

    const rows = await this.model
      .aggregate<{
        totalDocuments: number;
        totalSizeBytes: number;
        expiringSoonCount: number;
        expiredCount: number;
      }>([
        { $match: { userId, deletedAt: null } },
        {
          $group: {
            _id: null,
            totalDocuments: { $sum: 1 },
            totalSizeBytes: { $sum: '$file.size' },
            expiredCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $ne: ['$expiryDate', null] },
                      { $lt: ['$expiryDate', startOfTodayUtc] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            expiringSoonCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $ne: ['$expiryDate', null] },
                      { $gte: ['$expiryDate', startOfTodayUtc] },
                      { $lte: ['$expiryDate', soonBoundary] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ])
      .exec();

    const first = rows[0];
    return {
      totalDocuments: first?.totalDocuments ?? 0,
      totalSizeBytes: first?.totalSizeBytes ?? 0,
      expiringSoonCount: first?.expiringSoonCount ?? 0,
      expiredCount: first?.expiredCount ?? 0,
    };
  }

  async listDistinctTags(userId: string): Promise<string[]> {
    await connectToDatabase();
    const tags = await this.model.distinct('tags', { userId, deletedAt: null }).exec();
    return (tags as string[])
      .filter((t) => typeof t === 'string' && t.trim().length > 0)
      .sort((a, b) => a.localeCompare(b));
  }

  async findDueForExpiryReminder(now: Date = new Date()): Promise<FinancialDocumentRecord[]> {
    await connectToDatabase();
    const pastWindow = new Date(now.getTime() - 30 * 86_400_000);
    const futureWindow = new Date(now.getTime() + DOCUMENT_LIMITS.REMINDER_WINDOW_DAYS * 86_400_000);
    const cooldownThreshold = new Date(
      now.getTime() - DOCUMENT_LIMITS.REMINDER_COOLDOWN_DAYS * 86_400_000,
    );

    return this.model
      .find({
        deletedAt: null,
        expiryDate: { $gte: pastWindow, $lte: futureWindow },
        $or: [
          { expiryReminderSentAt: null },
          { expiryReminderSentAt: { $lt: cooldownThreshold } },
        ],
      })
      .sort({ expiryDate: 1 })
      .limit(200)
      .lean<FinancialDocumentRecord[]>()
      .exec();
  }

  async markExpiryReminderSent(documentId: string, sentAt: Date = new Date()): Promise<void> {
    await connectToDatabase();
    await this.model
      .updateOne({ _id: documentId }, { $set: { expiryReminderSentAt: sentAt } })
      .exec();
  }
}

export const documentRepository = new DocumentRepository();
