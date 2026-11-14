import type { FilterQuery } from 'mongoose';
import { AUDIT_LIMITS, type AuditAction, type AuditEntityType } from '@/constants/activity';
import { connectToDatabase, escapeRegex } from '@/lib/mongoose';
import { AuditLogModel, type AuditLogDocument } from './model';
import type { ActivityPaginationDTO, ListActivityQuery } from './schema';

export interface CreateAuditLogInput {
  userId: string;
  entity: AuditEntityType;
  entityId: string;
  entityLabel: string;
  action: AuditAction;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  changes: AuditLogDocument['changes'];
  ipHash: string;
  userAgent: string;
}

class ActivityRepository {
  async create(input: CreateAuditLogInput): Promise<AuditLogDocument> {
    await connectToDatabase();
    const created = await AuditLogModel.create({
      userId: input.userId,
      entity: input.entity,
      entityId: input.entityId,
      entityLabel: input.entityLabel,
      action: input.action,
      before: input.before,
      after: input.after,
      changes: input.changes,
      ipHash: input.ipHash,
      userAgent: input.userAgent,
      createdAt: new Date(),
    });
    return created.toObject();
  }

  async listForUser(
    userId: string,
    query: ListActivityQuery,
  ): Promise<{
    items: AuditLogDocument[];
    pagination: ActivityPaginationDTO;
    summary: {
      totalEvents: number;
      byAction: Partial<Record<AuditAction, number>>;
      byEntity: Partial<Record<AuditEntityType, number>>;
    };
  }> {
    await connectToDatabase();

    const filter: FilterQuery<AuditLogDocument> = { userId };

    if (query.entity) {
      filter.entity = query.entity;
    }
    if (query.action) {
      filter.action = query.action;
    }
    if (query.from || query.to) {
      const range: Record<string, Date> = {};
      if (query.from) {
        const fromDate = new Date(query.from);
        if (!Number.isNaN(fromDate.getTime())) {
          range.$gte = fromDate;
        }
      }
      if (query.to) {
        const toDate = new Date(query.to);
        if (!Number.isNaN(toDate.getTime())) {
          if (query.to.length === 10) {
            toDate.setUTCHours(23, 59, 59, 999);
          }
          range.$lte = toDate;
        }
      }
      if (Object.keys(range).length > 0) {
        filter.createdAt = range;
      }
    }

    if (query.search && query.search.trim().length > 0) {
      const regex = new RegExp(escapeRegex(query.search.trim()), 'i');
      filter.$or = [
        { entityLabel: regex },
        { entityId: regex },
        { 'changes.field': regex },
        { 'changes.label': regex },
        { 'changes.after': regex },
      ];
    }

    const page = Math.max(1, query.page);
    const limit = Math.min(AUDIT_LIMITS.MAX_PAGE_SIZE, Math.max(1, query.limit));
    const skip = (page - 1) * limit;

    const [items, total, actionFacets, entityFacets] = await Promise.all([
      AuditLogModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean<AuditLogDocument[]>(),
      AuditLogModel.countDocuments(filter),
      AuditLogModel.aggregate<{ _id: AuditAction; count: number }>([
        { $match: { userId } },
        { $group: { _id: '$action', count: { $sum: 1 } } },
      ]),
      AuditLogModel.aggregate<{ _id: AuditEntityType; count: number }>([
        { $match: { userId } },
        { $group: { _id: '$entity', count: { $sum: 1 } } },
      ]),
    ]);

    const byAction: Partial<Record<AuditAction, number>> = {};
    let totalEvents = 0;
    for (const row of actionFacets) {
      byAction[row._id] = row.count;
      totalEvents += row.count;
    }

    const byEntity: Partial<Record<AuditEntityType, number>> = {};
    for (const row of entityFacets) {
      byEntity[row._id] = row.count;
    }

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
      summary: {
        totalEvents,
        byAction,
        byEntity,
      },
    };
  }

  async findEntityHistory(
    userId: string,
    entity: AuditEntityType,
    entityId: string,
  ): Promise<AuditLogDocument[]> {
    await connectToDatabase();
    return AuditLogModel.find({ userId, entity, entityId })
      .sort({ createdAt: -1 })
      .limit(AUDIT_LIMITS.MAX_HISTORY_ITEMS)
      .lean<AuditLogDocument[]>();
  }
}

export const activityRepository = new ActivityRepository();
