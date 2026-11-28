import mongoose from 'mongoose';
import { ADMIN_LIMITS } from '@/constants/admin';
import { connectToDatabase, escapeRegex } from '@/lib/mongoose';
import { AuthTokenModel, LoginHistoryModel, UserModel, type UserDocument } from '@/modules/auth/model';
import { ContactMessageModel, SubscriberModel } from '@/modules/marketing/model';
import { FeedbackModel } from '@/modules/support/model';
import {
  AiUsageLogModel,
  AnnouncementModel,
  CronJobRunModel,
  EmailLogModel,
  FeatureFlagsModel,
  type AnnouncementDocument,
  type CronJobRunDocument,
  type EmailLogDocument,
  type FeatureFlagsDocument,
} from './model';
import type {
  AdminEmailLogsQuery,
  AdminModuleRecordCountDTO,
  AdminUsersQuery,
} from './schema';

const AGGREGATE_MODULES: ReadonlyArray<{
  key: string;
  label: string;
  collection: string;
}> = [
  { key: 'accounts', label: 'Accounts', collection: 'accounts' },
  { key: 'expenses', label: 'Expenses', collection: 'expenses' },
  { key: 'incomes', label: 'Incomes', collection: 'incomes' },
  { key: 'budgets', label: 'Budgets', collection: 'budgets' },
  { key: 'bills', label: 'Bills & Subs', collection: 'bills' },
  { key: 'loans', label: 'Loans', collection: 'loans' },
  { key: 'investments', label: 'Holdings', collection: 'investment_holdings' },
  { key: 'groups', label: 'Groups', collection: 'groups' },
  { key: 'assets', label: 'Assets', collection: 'assets' },
  { key: 'liabilities', label: 'Liabilities', collection: 'liabilities' },
  { key: 'documents', label: 'Documents', collection: 'documents' },
  { key: 'goals', label: 'Savings Goals', collection: 'financial_goals' },
];

/**
 * Strictly aggregate-only repository for the owner Admin Panel.
 * Never returns raw user financial rows (expenses, balances, notes, or merchants).
 */
export class AdminRepository {
  async countRecordsByModule(userId?: string): Promise<AdminModuleRecordCountDTO[]> {
    await connectToDatabase();
    const db = mongoose.connection.db;
    if (!db) {
      return AGGREGATE_MODULES.map((m) => ({ module: m.key, label: m.label, count: 0 }));
    }

    const filter: Record<string, unknown> = userId ? { userId, deletedAt: null } : { deletedAt: null };
    const counts = await Promise.all(
      AGGREGATE_MODULES.map(async (mod) => {
        try {
          const count = await db.collection(mod.collection).countDocuments(filter);
          return { module: mod.key, label: mod.label, count };
        } catch {
          return { module: mod.key, label: mod.label, count: 0 };
        }
      }),
    );

    return counts;
  }

  async aggregateStorageUsage(userId?: string): Promise<{ bytes: number; documentCount: number }> {
    await connectToDatabase();
    const db = mongoose.connection.db;
    if (!db) return { bytes: 0, documentCount: 0 };

    const match: Record<string, unknown> = userId ? { userId, deletedAt: null } : { deletedAt: null };
    try {
      const [docStats, feedbackStats] = await Promise.all([
        db
          .collection('documents')
          .aggregate<{ totalBytes: number; count: number }>([
            { $match: match },
            {
              $group: {
                _id: null,
                totalBytes: { $sum: { $ifNull: ['$file.size', 0] } },
                count: { $sum: 1 },
              },
            },
          ])
          .toArray(),
        db
          .collection('feedback')
          .aggregate<{ totalBytes: number }>([
            { $match: { ...match, screenshot: { $ne: null } } },
            {
              $group: {
                _id: null,
                totalBytes: { $sum: { $ifNull: ['$screenshot.sizeBytes', 0] } },
              },
            },
          ])
          .toArray(),
      ]);

      return {
        bytes: (docStats[0]?.totalBytes ?? 0) + (feedbackStats[0]?.totalBytes ?? 0),
        documentCount: docStats[0]?.count ?? 0,
      };
    } catch {
      return { bytes: 0, documentCount: 0 };
    }
  }

  async getOverviewUserStats() {
    await connectToDatabase();
    const now = new Date();
    const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const sevenDaysAgo = new Date(now.getTime() - ADMIN_LIMITS.ACTIVE_USER_WINDOW_DAYS * 86_400_000);
    const windowStart = new Date(
      todayStart.getTime() - (ADMIN_LIMITS.DAILY_SIGNUP_WINDOW_DAYS - 1) * 86_400_000,
    );

    const [
      totalUsers,
      disabledUsers,
      newUsersToday,
      newUsers7d,
      activeUserIds,
      dailySignupRows,
      openContacts,
      openFeedback,
      activeSubscribers,
    ] = await Promise.all([
      UserModel.countDocuments({ deletedAt: null }).exec(),
      UserModel.countDocuments({ deletedAt: null, disabledAt: { $ne: null } }).exec(),
      UserModel.countDocuments({ deletedAt: null, createdAt: { $gte: todayStart } }).exec(),
      UserModel.countDocuments({ deletedAt: null, createdAt: { $gte: sevenDaysAgo } }).exec(),
      LoginHistoryModel.distinct('userId', {
        status: 'success',
        createdAt: { $gte: sevenDaysAgo },
      }).exec(),
      UserModel.aggregate<{ _id: string; count: number }>([
        { $match: { deletedAt: null, createdAt: { $gte: windowStart } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' } },
            count: { $sum: 1 },
          },
        },
      ]).exec(),
      ContactMessageModel.countDocuments({ deletedAt: null, status: { $ne: 'replied' } }).exec(),
      FeedbackModel.countDocuments({ deletedAt: null, status: { $ne: 'resolved' } }).exec(),
      SubscriberModel.countDocuments({ deletedAt: null, status: 'active' }).exec(),
    ]);

    const dailyMap = new Map<string, number>(dailySignupRows.map((r) => [r._id, r.count]));

    return {
      totalUsers,
      disabledUsers,
      newUsersToday,
      newUsers7d,
      activeUsers7d: activeUserIds.length,
      dailyMap,
      openInboxCount: openContacts + openFeedback,
      activeSubscribers,
    };
  }

  async listUsers(query: AdminUsersQuery) {
    await connectToDatabase();
    const filter: Record<string, unknown> = { deletedAt: null };

    if (query.role !== 'all') {
      filter.role = query.role;
    }
    if (query.status === 'active') {
      filter.disabledAt = null;
    } else if (query.status === 'disabled') {
      filter.disabledAt = { $ne: null };
    } else if (query.status === 'unverified') {
      filter.emailVerified = null;
    }

    if (query.search && query.search.trim().length > 0) {
      const regex = new RegExp(escapeRegex(query.search.trim()), 'i');
      filter.$or = [{ name: regex }, { email: regex }];
    }

    const skip = (query.page - 1) * query.limit;

    const [users, total, totalAll, disabledAll, unverifiedAll, adminsAll] = await Promise.all([
      UserModel.find(filter)
        .select(
          'name email role emailVerified disabledAt disabledReason currency timezone supportAccessExpiresAt createdAt',
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.limit)
        .lean<UserDocument[]>()
        .exec(),
      UserModel.countDocuments(filter).exec(),
      UserModel.countDocuments({ deletedAt: null }).exec(),
      UserModel.countDocuments({ deletedAt: null, disabledAt: { $ne: null } }).exec(),
      UserModel.countDocuments({ deletedAt: null, emailVerified: null }).exec(),
      UserModel.countDocuments({ deletedAt: null, role: 'admin' }).exec(),
    ]);

    const userIds = users.map((u) => String(u._id));
    const lastLogins =
      userIds.length > 0
        ? await LoginHistoryModel.aggregate<{ _id: string; lastLoginAt: Date }>([
            { $match: { userId: { $in: userIds }, status: 'success' } },
            { $group: { _id: '$userId', lastLoginAt: { $max: '$createdAt' } } },
          ]).exec()
        : [];
    const lastLoginMap = new Map(lastLogins.map((row) => [row._id, row.lastLoginAt]));

    return {
      users,
      total,
      lastLoginMap,
      counts: {
        total: totalAll,
        active: Math.max(0, totalAll - disabledAll),
        disabled: disabledAll,
        unverified: unverifiedAll,
        admins: adminsAll,
      },
    };
  }

  async findUserById(userId: string): Promise<UserDocument | null> {
    await connectToDatabase();
    if (!mongoose.Types.ObjectId.isValid(userId)) return null;
    return UserModel.findOne({ _id: userId, deletedAt: null })
      .select(
        'name email role emailVerified disabledAt disabledReason currency timezone supportAccessExpiresAt tokenVersion createdAt',
      )
      .lean<UserDocument>()
      .exec();
  }

  async countActiveSessionsForUser(userId: string): Promise<number> {
    await connectToDatabase();
    return AuthTokenModel.countDocuments({
      userId,
      type: 'refresh_session',
      usedAt: null,
      expiresAt: { $gt: new Date() },
    }).exec();
  }

  async getLastLoginForUser(userId: string): Promise<Date | null> {
    await connectToDatabase();
    const row = await LoginHistoryModel.findOne({ userId, status: 'success' })
      .sort({ createdAt: -1 })
      .select('createdAt')
      .lean<{ createdAt: Date }>()
      .exec();
    return row?.createdAt ?? null;
  }

  async setUserDisabled(
    userId: string,
    disabled: boolean,
    reason?: string,
  ): Promise<UserDocument | null> {
    await connectToDatabase();
    const update = disabled
      ? {
          $set: {
            disabledAt: new Date(),
            disabledReason: reason?.trim() || 'Disabled by administrator',
          },
          $inc: { tokenVersion: 1 },
        }
      : {
          $set: {
            disabledAt: null,
            disabledReason: null,
          },
        };

    const updated = await UserModel.findOneAndUpdate(
      { _id: userId, deletedAt: null },
      update,
      { new: true },
    )
      .lean<UserDocument>()
      .exec();

    if (disabled) {
      await AuthTokenModel.updateMany(
        { userId, type: 'refresh_session', usedAt: null },
        { $set: { usedAt: new Date() } },
      ).exec();
    }

    return updated;
  }

  async forceLogoutUser(userId: string): Promise<number> {
    await connectToDatabase();
    await UserModel.updateOne({ _id: userId, deletedAt: null }, { $inc: { tokenVersion: 1 } }).exec();
    const res = await AuthTokenModel.updateMany(
      { userId, type: 'refresh_session', usedAt: null },
      { $set: { usedAt: new Date() } },
    ).exec();
    return res.modifiedCount;
  }

  async softDeleteUserOnRequest(userId: string): Promise<UserDocument | null> {
    await connectToDatabase();
    const now = new Date();
    const updated = await UserModel.findOneAndUpdate(
      { _id: userId, deletedAt: null },
      {
        $set: {
          deletedAt: now,
          disabledAt: now,
          disabledReason: 'Deleted on user request',
        },
        $inc: { tokenVersion: 1 },
      },
      { new: true },
    )
      .lean<UserDocument>()
      .exec();

    await AuthTokenModel.updateMany(
      { userId, usedAt: null },
      { $set: { usedAt: now } },
    ).exec();

    return updated;
  }

  async getAiUsageAggregates(monthKey: string) {
    await connectToDatabase();
    const [providerRows, geminiKeyRows, userRows] = await Promise.all([
      AiUsageLogModel.aggregate<{
        _id: 'gemini' | 'grok' | 'nvidia';
        calls: number;
        cachedCalls: number;
        failures: number;
        avgDurationMs: number;
        estimatedCostUsd: number;
      }>([
        { $match: { monthKey } },
        {
          $group: {
            _id: '$provider',
            calls: { $sum: 1 },
            cachedCalls: { $sum: { $cond: [{ $eq: ['$status', 'cached'] }, 1, 0] } },
            failures: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
            avgDurationMs: { $avg: '$durationMs' },
            estimatedCostUsd: { $sum: '$estimatedCostUsd' },
          },
        },
      ]).exec(),
      AiUsageLogModel.aggregate<{
        _id: number;
        calls: number;
        failures: number;
      }>([
        { $match: { monthKey, provider: 'gemini', keyIndex: { $ne: null } } },
        {
          $group: {
            _id: '$keyIndex',
            calls: { $sum: 1 },
            failures: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
          },
        },
      ]).exec(),
      AiUsageLogModel.aggregate<{
        _id: string;
        calls: number;
        failures: number;
        estimatedCostUsd: number;
        lastUsedAt: Date;
      }>([
        { $match: { monthKey, userId: { $ne: null } } },
        {
          $group: {
            _id: '$userId',
            calls: { $sum: 1 },
            failures: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
            estimatedCostUsd: { $sum: '$estimatedCostUsd' },
            lastUsedAt: { $max: '$createdAt' },
          },
        },
        { $sort: { calls: -1 } },
        { $limit: 50 },
      ]).exec(),
    ]);

    const userIds = userRows
      .map((r) => r._id)
      .filter((id) => mongoose.Types.ObjectId.isValid(id));
    const users =
      userIds.length > 0
        ? await UserModel.find({ _id: { $in: userIds } })
            .select('name email')
            .lean<Array<{ _id: unknown; name: string; email: string }>>()
            .exec()
        : [];
    const userMap = new Map(users.map((u) => [String(u._id), u]));

    return { providerRows, geminiKeyRows, userRows, userMap };
  }

  async listCronRuns(limit = 40): Promise<{
    latestByJob: Map<string, CronJobRunDocument>;
    recentRuns: CronJobRunDocument[];
  }> {
    await connectToDatabase();
    const [latestRows, recentRuns] = await Promise.all([
      CronJobRunModel.aggregate<CronJobRunDocument>([
        { $sort: { startedAt: -1 } },
        { $group: { _id: '$jobKey', latest: { $first: '$$ROOT' } } },
        { $replaceRoot: { newRoot: '$latest' } },
      ]).exec(),
      CronJobRunModel.find()
        .sort({ startedAt: -1 })
        .limit(limit)
        .lean<CronJobRunDocument[]>()
        .exec(),
    ]);

    return {
      latestByJob: new Map(latestRows.map((row) => [row.jobKey, row])),
      recentRuns,
    };
  }

  async listEmailLogs(query: AdminEmailLogsQuery): Promise<{
    items: EmailLogDocument[];
    stats: { total: number; sent: number; failed: number; retried: number };
  }> {
    await connectToDatabase();
    const filter: Record<string, unknown> = {};
    if (query.status !== 'all') {
      filter.status = query.status;
    }
    if (query.search && query.search.trim().length > 0) {
      const regex = new RegExp(escapeRegex(query.search.trim()), 'i');
      filter.$or = [{ to: regex }, { subject: regex }, { template: regex }];
    }

    const [items, total, sent, failed, retried] = await Promise.all([
      EmailLogModel.find(filter)
        .sort({ createdAt: -1 })
        .limit(query.limit)
        .lean<EmailLogDocument[]>()
        .exec(),
      EmailLogModel.countDocuments().exec(),
      EmailLogModel.countDocuments({ status: 'sent' }).exec(),
      EmailLogModel.countDocuments({ status: 'failed' }).exec(),
      EmailLogModel.countDocuments({ retryCount: { $gt: 0 } }).exec(),
    ]);

    return { items, stats: { total, sent, failed, retried } };
  }

  async findEmailLogById(id: string): Promise<EmailLogDocument | null> {
    await connectToDatabase();
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    return EmailLogModel.findById(id).lean<EmailLogDocument>().exec();
  }

  async updateEmailLogRetry(
    id: string,
    update: { status: 'sent' | 'failed'; messageId: string | null; errorMessage: string | null },
  ): Promise<EmailLogDocument | null> {
    await connectToDatabase();
    return EmailLogModel.findByIdAndUpdate(
      id,
      {
        $set: {
          status: update.status,
          messageId: update.messageId,
          errorMessage: update.errorMessage,
          lastAttemptAt: new Date(),
        },
        $inc: { retryCount: 1 },
      },
      { new: true },
    )
      .lean<EmailLogDocument>()
      .exec();
  }

  async listInboxRaw() {
    await connectToDatabase();
    const [contacts, feedbacks] = await Promise.all([
      ContactMessageModel.find({ deletedAt: null })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean()
        .exec(),
      FeedbackModel.find({ deletedAt: null })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean()
        .exec(),
    ]);
    return { contacts, feedbacks };
  }

  async upsertFeatureFlags(
    patch: Partial<
      Pick<
        FeatureFlagsDocument,
        'showPricingPage' | 'signupsOpen' | 'aiEnabled' | 'maintenanceMode' | 'maintenanceMessage'
      >
    >,
    updatedBy: string,
  ): Promise<FeatureFlagsDocument> {
    await connectToDatabase();
    return FeatureFlagsModel.findOneAndUpdate(
      { key: 'global' },
      { $set: { ...patch, updatedBy } },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
    )
      .lean<FeatureFlagsDocument>()
      .exec();
  }

  async listAnnouncements(onlyActive = false): Promise<AnnouncementDocument[]> {
    await connectToDatabase();
    const filter: Record<string, unknown> = { deletedAt: null };
    if (onlyActive) {
      filter.active = true;
    }
    return AnnouncementModel.find(filter)
      .sort({ createdAt: -1 })
      .limit(50)
      .lean<AnnouncementDocument[]>()
      .exec();
  }

  async createAnnouncement(data: {
    title: string;
    message: string;
    severity: AnnouncementDocument['severity'];
    ctaLabel: string | null;
    ctaUrl: string | null;
    active: boolean;
    dismissible: boolean;
    startsAt: Date | null;
    endsAt: Date | null;
    createdBy: string;
  }): Promise<AnnouncementDocument> {
    await connectToDatabase();
    const created = await AnnouncementModel.create(data);
    return created.toObject() as AnnouncementDocument;
  }

  async updateAnnouncement(
    id: string,
    patch: Partial<AnnouncementDocument>,
  ): Promise<AnnouncementDocument | null> {
    await connectToDatabase();
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    return AnnouncementModel.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { $set: patch },
      { new: true, runValidators: true },
    )
      .lean<AnnouncementDocument>()
      .exec();
  }

  async softDeleteAnnouncement(id: string): Promise<AnnouncementDocument | null> {
    await connectToDatabase();
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    return AnnouncementModel.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { $set: { deletedAt: new Date(), active: false } },
      { new: true },
    )
      .lean<AnnouncementDocument>()
      .exec();
  }
}

export const adminRepository = new AdminRepository();
