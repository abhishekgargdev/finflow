import mongoose, { type QueryFilter } from 'mongoose';
import { BaseRepository } from '@/lib/base-repository';
import { connectToDatabase } from '@/lib/mongoose';
import {
  NotificationModel,
  type NotificationDeliveryLog,
  type NotificationDocument,
} from './model';
import type { ListNotificationsQuery } from './schema';

export interface CreateNotificationRepoInput {
  type: NotificationDocument['type'];
  title: string;
  body: string;
  link: string | null;
  severity: NotificationDocument['severity'];
  dedupeKey: string | null;
  channels: NotificationDeliveryLog;
  metadata: Record<string, string | number | boolean | null>;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class NotificationRepository extends BaseRepository<NotificationDocument> {
  constructor() {
    super(NotificationModel);
  }

  /**
   * Inserts a notification while enforcing `(userId, dedupeKey)` uniqueness cleanly.
   */
  async createWithDedupe(
    userId: string,
    input: CreateNotificationRepoInput,
  ): Promise<{ created: boolean; doc: NotificationDocument | null }> {
    await connectToDatabase();
    try {
      const [created] = await NotificationModel.create([
        {
          userId,
          type: input.type,
          title: input.title,
          body: input.body,
          link: input.link,
          severity: input.severity,
          readAt: null,
          dedupeKey: input.dedupeKey,
          channels: input.channels,
          emailDigestedAt: null,
          metadata: input.metadata,
          deletedAt: null,
        },
      ]);
      return { created: true, doc: created.toObject() as NotificationDocument };
    } catch (error) {
      if (
        input.dedupeKey &&
        error &&
        typeof error === 'object' &&
        'code' in error &&
        (error as { code?: number }).code === 11000
      ) {
        const existing = await NotificationModel.findOne({
          userId,
          dedupeKey: input.dedupeKey,
          deletedAt: null,
        })
          .lean<NotificationDocument>()
          .exec();
        return { created: false, doc: existing ?? null };
      }
      throw error;
    }
  }

  /**
   * Updates channel delivery statuses after async email/push fan-out completes.
   */
  async updateDeliveryLog(
    userId: string,
    notificationId: string,
    channels: NotificationDeliveryLog,
  ): Promise<void> {
    await connectToDatabase();
    await NotificationModel.updateOne(
      { _id: notificationId, userId, deletedAt: null },
      { $set: { channels } },
    ).exec();
  }

  /**
   * Lists notifications with cursor pagination (for infinite scroll), filters, search, and unread count.
   */
  async listFiltered(
    userId: string,
    query: ListNotificationsQuery,
  ): Promise<{
    items: NotificationDocument[];
    total: number;
    unreadCount: number;
    nextCursor: string | null;
    hasMore: boolean;
  }> {
    await connectToDatabase();

    const baseFilter: QueryFilter<NotificationDocument> = {
      userId,
      deletedAt: null,
      'channels.inApp': true,
    };

    if (query.tab === 'unread') {
      baseFilter.readAt = null;
    }
    if (query.type) {
      baseFilter.type = query.type;
    }
    if (query.severity) {
      baseFilter.severity = query.severity;
    }
    if (query.search) {
      const regex = new RegExp(escapeRegex(query.search), 'i');
      baseFilter.$or = [{ title: regex }, { body: regex }];
    }

    const pageFilter: QueryFilter<NotificationDocument> = { ...baseFilter };
    if (query.cursor && mongoose.Types.ObjectId.isValid(query.cursor)) {
      pageFilter._id = { $lt: new mongoose.Types.ObjectId(query.cursor) };
    }

    const [rows, total, unreadCount] = await Promise.all([
      NotificationModel.find(pageFilter)
        .sort({ _id: -1 })
        .limit(query.limit + 1)
        .lean<NotificationDocument[]>()
        .exec(),
      NotificationModel.countDocuments(baseFilter).exec(),
      this.countUnread(userId),
    ]);

    const hasMore = rows.length > query.limit;
    const items = hasMore ? rows.slice(0, query.limit) : rows;
    const nextCursor = hasMore && items.length > 0 ? String(items[items.length - 1]._id) : null;

    return { items, total, unreadCount, nextCursor, hasMore };
  }

  async countUnread(userId: string): Promise<number> {
    await connectToDatabase();
    return NotificationModel.countDocuments({
      userId,
      deletedAt: null,
      'channels.inApp': true,
      readAt: null,
    }).exec();
  }

  async markReadState(
    userId: string,
    id: string,
    read: boolean,
  ): Promise<NotificationDocument | null> {
    await connectToDatabase();
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    return NotificationModel.findOneAndUpdate(
      { _id: id, userId, deletedAt: null },
      { $set: { readAt: read ? new Date() : null } },
      { new: true },
    )
      .lean<NotificationDocument>()
      .exec();
  }

  async markAllRead(
    userId: string,
    type?: NotificationDocument['type'],
  ): Promise<number> {
    await connectToDatabase();
    const filter: QueryFilter<NotificationDocument> = {
      userId,
      deletedAt: null,
      'channels.inApp': true,
      readAt: null,
    };
    if (type) {
      filter.type = type;
    }
    const result = await NotificationModel.updateMany(filter, {
      $set: { readAt: new Date() },
    }).exec();
    return result.modifiedCount ?? 0;
  }

  async softDeleteNotification(userId: string, id: string): Promise<boolean> {
    await connectToDatabase();
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return false;
    }
    const res = await NotificationModel.updateOne(
      { _id: id, userId, deletedAt: null },
      { $set: { deletedAt: new Date() } },
    ).exec();
    return (res.modifiedCount ?? 0) > 0;
  }

  /**
   * Fetches undigested notifications marked `channels.email = 'batched'` within the lookback window.
   */
  async findBatchedEmailPending(
    sinceUtc: Date,
    limit = 1000,
  ): Promise<NotificationDocument[]> {
    await connectToDatabase();
    return NotificationModel.find({
      'channels.email': 'batched',
      emailDigestedAt: null,
      deletedAt: null,
      createdAt: { $gte: sinceUtc },
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean<NotificationDocument[]>()
      .exec();
  }

  async markEmailDigested(ids: readonly string[], now: Date): Promise<void> {
    if (ids.length === 0) return;
    await connectToDatabase();
    await NotificationModel.updateMany(
      { _id: { $in: ids } },
      { $set: { emailDigestedAt: now, 'channels.email': 'sent' } },
    ).exec();
  }

  async findRecentByUser(
    userId: string,
    sinceUtc: Date,
    limit = 10,
  ): Promise<NotificationDocument[]> {
    await connectToDatabase();
    return NotificationModel.find({
      userId,
      deletedAt: null,
      'channels.inApp': true,
      createdAt: { $gte: sinceUtc },
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean<NotificationDocument[]>()
      .exec();
  }
}

export const notificationRepository = new NotificationRepository();
