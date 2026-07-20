import type { ClientSession } from 'mongoose';
import { BaseRepository } from '@/lib/base-repository';
import { GoogleConnectionModel, type GoogleConnectionDocument } from './model';

/**
 * User-scoped repository for Google Sheets connections and sync metadata.
 */
class GoogleConnectionRepository extends BaseRepository<GoogleConnectionDocument> {
  constructor() {
    super(GoogleConnectionModel);
  }

  async findActiveByUserId(userId: string): Promise<GoogleConnectionDocument | null> {
    return this.model.findOne({ userId, deletedAt: null }).exec();
  }

  async upsertByUserId(
    userId: string,
    update: Partial<GoogleConnectionDocument>,
    session?: ClientSession,
  ): Promise<GoogleConnectionDocument> {
    const doc = await this.model
      .findOneAndUpdate(
        { userId, deletedAt: null },
        {
          $set: update,
          $setOnInsert: { userId, deletedAt: null },
        },
        {
          new: true,
          upsert: true,
          runValidators: true,
          session,
        },
      )
      .exec();

    if (!doc) {
      throw new Error('Failed to save Google Sheets connection record.');
    }

    return doc;
  }

  async findConnectionsEligibleForDailySync(limit = 200): Promise<GoogleConnectionDocument[]> {
    return this.model
      .find({
        deletedAt: null,
        status: 'connected',
        autoDailySync: true,
        encryptedRefreshToken: { $ne: null },
      })
      .sort({ lastSyncedAt: 1 })
      .limit(limit)
      .exec();
  }
}

export const googleConnectionRepository = new GoogleConnectionRepository();
