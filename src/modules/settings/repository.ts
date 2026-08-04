import type { ClientSession } from 'mongoose';
import type { CurrencyCode } from '@/constants/currencies';
import { BaseRepository } from '@/lib/base-repository';
import {
  PushSubscriptionModel,
  UserSettingsModel,
  type PushSubscriptionDocument,
  type UserSettingsDocument,
} from './model';

class UserSettingsRepository extends BaseRepository<UserSettingsDocument> {
  constructor() {
    super(UserSettingsModel);
  }

  async findOrCreateByUserId(
    userId: string,
    defaults?: {
      currency?: string;
      timezone?: string;
      theme?: 'dark' | 'light' | 'system';
      aiEnabled?: boolean;
    },
  ): Promise<UserSettingsDocument> {
    const existing = await this.model.findOne({ userId, deletedAt: null }).exec();
    if (existing) return existing;

    const created = await this.model.create({
      userId,
      preferences: {
        ...(defaults?.currency ? { currency: defaults.currency as CurrencyCode } : {}),
        ...(defaults?.timezone ? { timezone: defaults.timezone } : {}),
      },
      appearance: {
        ...(defaults?.theme ? { theme: defaults.theme } : {}),
      },
      ai: {
        enabled: defaults?.aiEnabled ?? true,
        preferredProvider: 'auto',
      },
    });
    return created;
  }

  async updateFieldsByUserId(
    userId: string,
    setFields: Record<string, unknown>,
    session?: ClientSession,
  ): Promise<UserSettingsDocument> {
    const updated = await this.model
      .findOneAndUpdate(
        { userId, deletedAt: null },
        {
          $set: setFields,
          $setOnInsert: { userId, deletedAt: null },
        },
        { new: true, upsert: true, runValidators: true, session },
      )
      .exec();

    if (!updated) {
      throw new Error('Could not persist user settings.');
    }
    return updated;
  }
}

class PushSubscriptionRepository extends BaseRepository<PushSubscriptionDocument> {
  constructor() {
    super(PushSubscriptionModel);
  }

  async listActiveByUserId(userId: string): Promise<PushSubscriptionDocument[]> {
    return this.model
      .find({ userId, deletedAt: null })
      .sort({ createdAt: -1 })
      .limit(20)
      .exec();
  }

  async upsertSubscription(
    userId: string,
    data: {
      endpoint: string;
      keys: { p256dh: string; auth: string };
      userAgent: string;
      deviceLabel: string;
    },
  ): Promise<PushSubscriptionDocument> {
    const doc = await this.model
      .findOneAndUpdate(
        { userId, endpoint: data.endpoint, deletedAt: null },
        {
          $set: {
            keys: data.keys,
            userAgent: data.userAgent,
            deviceLabel: data.deviceLabel,
            deletedAt: null,
          },
          $setOnInsert: {
            userId,
            endpoint: data.endpoint,
          },
        },
        { new: true, upsert: true, runValidators: true },
      )
      .exec();

    if (!doc) {
      throw new Error('Could not save push subscription.');
    }
    return doc;
  }

  async softDeleteByEndpoint(userId: string, endpoint: string): Promise<boolean> {
    const res = await this.model
      .updateOne({ userId, endpoint, deletedAt: null }, { $set: { deletedAt: new Date() } })
      .exec();
    return res.modifiedCount > 0;
  }
}

export const userSettingsRepository = new UserSettingsRepository();
export const pushSubscriptionRepository = new PushSubscriptionRepository();
