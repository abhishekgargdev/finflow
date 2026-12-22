import { BaseRepository, type TenantScope } from '@/lib/base-repository';
import { connectToDatabase } from '@/lib/mongoose';
import {
  MediaModel,
  MediaUploadIntentModel,
  type MediaDocument,
  type MediaUploadIntentDocument,
} from './model';

export interface WorkspaceUsageAggregate {
  totalBytes: number;
  totalCount: number;
  breakdown: Array<{ kind: MediaDocument['kind']; count: number; bytes: number }>;
}

/**
 * Workspace-scoped repository for registered Media assets plus system job queries.
 */
export class MediaRepository extends BaseRepository<MediaDocument> {
  constructor() {
    super(MediaModel, {
      allowedSortFields: ['createdAt', 'bytes', 'kind'],
      defaultSortField: 'createdAt',
    });
  }

  /**
   * Finds an active asset visible to any member of the workspace (supports shared workspace access).
   */
  async findByIdInWorkspace(workspaceId: string, id: string): Promise<MediaDocument | null> {
    await connectToDatabase();
    return this.model
      .findOne({ _id: id, workspaceId, deletedAt: null, status: 'active' })
      .lean<MediaDocument>()
      .exec();
  }

  async findByPublicIdInWorkspace(
    workspaceId: string,
    publicId: string,
  ): Promise<MediaDocument | null> {
    await connectToDatabase();
    return this.model
      .findOne({ publicId, workspaceId, deletedAt: null })
      .lean<MediaDocument>()
      .exec();
  }

  async aggregateWorkspaceUsage(workspaceId: string): Promise<WorkspaceUsageAggregate> {
    await connectToDatabase();
    const rows = await this.model
      .aggregate<{ _id: MediaDocument['kind']; count: number; bytes: number }>([
        {
          $match: {
            workspaceId,
            deletedAt: null,
            status: 'active',
          },
        },
        {
          $group: {
            _id: '$kind',
            count: { $sum: 1 },
            bytes: { $sum: '$bytes' },
          },
        },
      ])
      .exec();

    const breakdown = rows.map((row) => ({
      kind: row._id,
      count: row.count,
      bytes: row.bytes,
    }));

    return {
      totalBytes: breakdown.reduce((acc, item) => acc + item.bytes, 0),
      totalCount: breakdown.reduce((acc, item) => acc + item.count, 0),
      breakdown,
    };
  }

  async findPendingDeletions(now: Date, limit = 50): Promise<MediaDocument[]> {
    await connectToDatabase();
    return this.model
      .find(
        {
          status: 'pending_delete',
          $or: [{ nextDeletionRetryAt: null }, { nextDeletionRetryAt: { $lte: now } }],
        },
        null,
        { skipWorkspaceScope: true } as Record<string, unknown>,
      )
      .sort({ updatedAt: 1 })
      .limit(limit)
      .lean<MediaDocument[]>()
      .exec();
  }

  async findExpiredTemporary(now: Date, limit = 100): Promise<MediaDocument[]> {
    await connectToDatabase();
    return this.model
      .find(
        {
          temporary: true,
          status: 'active',
          deletedAt: null,
          expiresAt: { $lte: now },
        },
        null,
        { skipWorkspaceScope: true } as Record<string, unknown>,
      )
      .limit(limit)
      .lean<MediaDocument[]>()
      .exec();
  }

  async markDeletionSucceeded(id: string): Promise<void> {
    await connectToDatabase();
    await this.model
      .updateOne(
        { _id: id },
        {
          $set: {
            status: 'deleted',
            nextDeletionRetryAt: null,
            lastDeletionError: null,
          },
        },
        { skipWorkspaceScope: true } as Record<string, unknown>,
      )
      .exec();
  }

  async markDeletionFailed(
    id: string,
    attempts: number,
    errorMessage: string,
    nextRetryAt: Date | null,
  ): Promise<void> {
    await connectToDatabase();
    await this.model
      .updateOne(
        { _id: id },
        {
          $set: {
            deletionAttempts: attempts,
            lastDeletionError: errorMessage,
            nextDeletionRetryAt: nextRetryAt,
          },
        },
        { skipWorkspaceScope: true } as Record<string, unknown>,
      )
      .exec();
  }

  async createForScope(
    scope: TenantScope,
    payload: Omit<
      Partial<MediaDocument>,
      'userId' | 'workspaceId' | '_id' | 'deletedAt' | 'createdBy' | 'updatedBy' | 'version'
    >,
  ): Promise<MediaDocument> {
    return this.create(scope, payload);
  }
}

export class MediaUploadIntentRepository extends BaseRepository<MediaUploadIntentDocument> {
  constructor() {
    super(MediaUploadIntentModel, {
      allowedSortFields: ['createdAt'],
      defaultSortField: 'createdAt',
    });
  }

  async findPendingById(
    scope: TenantScope,
    intentId: string,
  ): Promise<MediaUploadIntentDocument | null> {
    await connectToDatabase();
    return this.model
      .findOne({
        _id: intentId,
        workspaceId: scope.workspaceId,
        userId: scope.userId,
        deletedAt: null,
      })
      .lean<MediaUploadIntentDocument>()
      .exec();
  }

  async markRegistered(scope: TenantScope, intentId: string, mediaId: string): Promise<void> {
    await connectToDatabase();
    await this.model
      .updateOne(
        { _id: intentId, workspaceId: scope.workspaceId },
        {
          $set: {
            status: 'registered',
            registeredMediaId: mediaId,
            updatedBy: scope.userId,
          },
        },
      )
      .exec();
  }

  async findOrphanedIntents(
    cutoffDate: Date,
    limit = 100,
    now = new Date(),
  ): Promise<MediaUploadIntentDocument[]> {
    await connectToDatabase();
    return this.model
      .find(
        {
          status: 'pending',
          $or: [{ createdAt: { $lte: cutoffDate } }, { expiresAt: { $lte: now } }],
        },
        null,
        { skipWorkspaceScope: true } as Record<string, unknown>,
      )
      .limit(limit)
      .lean<MediaUploadIntentDocument[]>()
      .exec();
  }

  async markIntentCleaned(id: string): Promise<void> {
    await connectToDatabase();
    await this.model
      .updateOne({ _id: id }, { $set: { status: 'cleaned', deletedAt: new Date() } }, {
        skipWorkspaceScope: true,
      } as Record<string, unknown>)
      .exec();
  }
}

export const mediaRepository = new MediaRepository();
export const mediaUploadIntentRepository = new MediaUploadIntentRepository();
