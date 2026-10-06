import { getEnv } from '@/config/env';
import { APP_CONFIG } from '@/constants/app';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@/constants/cache';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import {
  NOTIFICATION_LIMITS,
  NOTIFICATION_TYPE_META,
  type NotificationDeliveryStatus,
} from '@/constants/notifications';
import { ROUTES } from '@/constants/routes';
import { sendEmail } from '@/lib/email';
import { NotFoundError } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import { logger } from '@/lib/logger';
import { connectToDatabase } from '@/lib/mongoose';
import { cacheDelete, cacheGet, cacheSet } from '@/lib/redis';
import { UserModel } from '@/modules/auth/model';
import { ExpenseModel } from '@/modules/expenses/model';
import { IncomeModel } from '@/modules/income/model';
import {
  PushSubscriptionModel,
  UserSettingsModel,
  type PushSubscriptionDocument,
  type UserSettingsDocument,
} from '@/modules/settings/model';
import { pushSubscriptionRepository } from '@/modules/settings/repository';
import {
  isWebPushConfigured,
  sendWebPushNotification,
  validatePushEndpointUrl,
} from '@/modules/settings/web-push';
import {
  groupNotificationsForDigest,
  resolveChannelDecision,
  sanitizeNotificationLink,
} from './calculations';
import {
  buildDailyNotificationDigestTemplate,
  buildNotificationEmailTemplate,
  buildWeeklyNotificationSummaryTemplate,
} from './emails';
import { publishNotificationEvent } from './events';
import type { NotificationDeliveryLog, NotificationDocument } from './model';
import { notificationRepository } from './repository';
import {
  notifyPayloadSchema,
  type DigestCronSummaryDTO,
  type ListNotificationsQuery,
  type NotificationDTO,
  type NotificationListResponse,
  type NotifyPayload,
  type NotifyResultDTO,
  type PushSubscribeInput,
  type PushSubscriptionDTO,
} from './schema';

function parseDeviceLabel(userAgent: string): string {
  const ua = userAgent || '';
  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua) && !/Edg\//i.test(ua)
      ? 'Chrome'
      : /Firefox\//i.test(ua)
        ? 'Firefox'
        : /Safari\//i.test(ua) && !/Chrome\//i.test(ua)
          ? 'Safari'
          : 'Web Browser';

  const os = /iPhone|iPad|iOS/i.test(ua)
    ? 'iOS'
    : /Android/i.test(ua)
      ? 'Android'
      : /Mac OS X|Macintosh/i.test(ua)
        ? 'macOS'
        : /Windows/i.test(ua)
          ? 'Windows'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Desktop';

  return `${browser} on ${os}`;
}

function toNotificationDTO(doc: NotificationDocument): NotificationDTO {
  return {
    id: String(doc._id),
    type: doc.type,
    title: doc.title,
    body: doc.body,
    link: doc.link ?? null,
    severity: doc.severity,
    readAt: doc.readAt ? new Date(doc.readAt).toISOString() : null,
    createdAt: new Date(doc.createdAt).toISOString(),
    dedupeKey: doc.dedupeKey ?? null,
    channels: {
      inApp: doc.channels?.inApp ?? true,
      email: doc.channels?.email ?? 'skipped',
      push: doc.channels?.push ?? 'skipped',
    },
    metadata: (doc.metadata as Record<string, string | number | boolean | null>) ?? {},
  };
}

function toPushSubscriptionDTO(doc: PushSubscriptionDocument): PushSubscriptionDTO {
  return {
    id: String(doc._id),
    endpoint: doc.endpoint,
    deviceLabel: doc.deviceLabel || parseDeviceLabel(doc.userAgent),
    createdAt: new Date(doc.createdAt).toISOString(),
    lastNotifiedAt: doc.lastNotifiedAt ? new Date(doc.lastNotifiedAt).toISOString() : null,
  };
}

function isSmtpConfigured(): boolean {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS } = getEnv();
  return Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS);
}

/**
 * Unified Notifications Service — the single entry point for every FinFlow module
 * to dispatch in-app, email (instant or daily digest), and Web Push (VAPID) notifications.
 */
export class NotificationService {
  /**
   * The ONLY method modules should call to send user notifications.
   * Respects per-type user preferences, quiet hours, daily email digest batching,
   * and `(userId, dedupeKey)` idempotency.
   */
  public static async notify(
    userId: string,
    rawPayload: NotifyPayload,
  ): Promise<NotifyResultDTO> {
    return notificationService.notify(userId, rawPayload);
  }

  public async notify(userId: string, rawPayload: NotifyPayload): Promise<NotifyResultDTO> {
    const payload = notifyPayloadSchema.parse(rawPayload);
    await connectToDatabase();

    const meta = NOTIFICATION_TYPE_META[payload.type];
    const safeLink = sanitizeNotificationLink(payload.link) ?? meta.defaultLink;

    const [user, settings] = await Promise.all([
      UserModel.findOne({ _id: userId, deletedAt: null })
        .select({ name: 1, email: 1, timezone: 1, preferences: 1 })
        .lean<{
          name: string;
          email: string;
          timezone?: string;
          preferences?: { emailAlerts?: boolean };
        }>()
        .exec(),
      UserSettingsModel.findOne({ userId, deletedAt: null })
        .lean<UserSettingsDocument>()
        .exec(),
    ]);

    const timezone =
      settings?.preferences?.timezone ?? user?.timezone ?? APP_CONFIG.DEFAULT_TIMEZONE;
    const quietHours = settings?.notifications?.quietHours ?? {
      enabled: false,
      start: '22:00',
      end: '07:00',
    };
    const emailDigestMode = settings?.notifications?.emailDigestMode ?? 'instant';

    const decision = resolveChannelDecision({
      type: payload.type,
      severity: payload.severity,
      channelMap: settings?.notifications?.channels ?? {},
      quietHours,
      emailDigestMode,
      timezone,
      forceChannels: payload.forceChannels,
    });

    // Respect legacy User.preferences.emailAlerts=false if UserSettings doc has not been created yet
    const effectiveEmailAction =
      !settings && user?.preferences?.emailAlerts === false && payload.forceChannels?.email !== true
        ? 'skip'
        : decision.emailAction;

    const initialDelivery: NotificationDeliveryLog = {
      inApp: decision.inApp,
      email: effectiveEmailAction === 'batch' ? 'batched' : 'skipped',
      push: 'skipped',
    };

    const { created, doc } = await notificationRepository.createWithDedupe(userId, {
      type: payload.type,
      title: payload.title,
      body: payload.body,
      link: safeLink,
      severity: payload.severity,
      dedupeKey: payload.dedupeKey ?? null,
      channels: initialDelivery,
      metadata: payload.metadata ?? {},
    });

    if (!created || !doc) {
      return {
        created: false,
        deduplicated: true,
        notification: doc ? toNotificationDTO(doc) : null,
        delivery: {
          inApp: false,
          email: 'skipped',
          push: 'skipped',
          pushSentCount: 0,
          pushPrunedCount: 0,
        },
      };
    }

    const notificationId = String(doc._id);
    let emailStatus: NotificationDeliveryStatus = initialDelivery.email;
    let pushStatus: Exclude<NotificationDeliveryStatus, 'batched'> = 'skipped';
    let pushSentCount = 0;
    let pushPrunedCount = 0;

    // Fan out email and Web Push without blocking or failing the caller's financial write
    await Promise.all([
      (async () => {
        if (effectiveEmailAction !== 'send' || !user?.email || !isSmtpConfigured()) {
          return;
        }
        try {
          const tpl =
            payload.emailTemplate ??
            buildNotificationEmailTemplate({
              userName: user.name,
              type: payload.type,
              severity: payload.severity,
              title: payload.title,
              body: payload.body,
              appUrl: getEnv().APP_URL,
              link: safeLink,
            });
          await sendEmail({
            to: user.email,
            subject: tpl.subject,
            html: tpl.html,
            text: tpl.text,
          });
          emailStatus = 'sent';
        } catch (error) {
          emailStatus = 'failed';
          logger.warn('Notification email delivery failed', {
            notificationId,
            type: payload.type,
            error,
          });
        }
      })(),
      (async () => {
        if (decision.pushAction !== 'send' || !isWebPushConfigured()) {
          return;
        }
        try {
          const subscriptions = await pushSubscriptionRepository.listActiveByUserId(userId);
          if (subscriptions.length === 0) return;

          for (const sub of subscriptions) {
            const result = await sendWebPushNotification(
              { endpoint: sub.endpoint, keys: sub.keys },
              {
                title: payload.title,
                body: payload.body,
                url: safeLink,
                tag: payload.dedupeKey ?? `finflow-${payload.type}`,
                severity: payload.severity,
                notificationId,
              },
            );
            if (result.delivered) {
              pushSentCount += 1;
              await PushSubscriptionModel.updateOne(
                { _id: sub._id },
                { $set: { lastNotifiedAt: new Date() } },
              ).exec();
            } else if (result.expired) {
              pushPrunedCount += 1;
              await PushSubscriptionModel.updateOne(
                { _id: sub._id },
                { $set: { deletedAt: new Date() } },
              ).exec();
            }
          }

          pushStatus = pushSentCount > 0 ? 'sent' : 'failed';
        } catch (error) {
          pushStatus = 'failed';
          logger.warn('Notification Web Push fan-out failed', {
            notificationId,
            type: payload.type,
            error,
          });
        }
      })(),
    ]);

    const finalChannels: NotificationDeliveryLog = {
      inApp: decision.inApp,
      email: emailStatus,
      push: pushStatus,
    };

    if (
      finalChannels.email !== initialDelivery.email ||
      finalChannels.push !== initialDelivery.push
    ) {
      await notificationRepository.updateDeliveryLog(userId, notificationId, finalChannels);
    }

    const dto: NotificationDTO = {
      ...toNotificationDTO(doc),
      channels: finalChannels,
    };

    if (decision.inApp) {
      await cacheDelete(CACHE_KEYS.NOTIFICATIONS_UNREAD_COUNT(userId));
      const unreadCount = await this.getUnreadCount(userId);
      publishNotificationEvent(userId, {
        event: 'notification',
        notification: dto,
        unreadCount,
      });
    }

    return {
      created: true,
      deduplicated: false,
      notification: dto,
      delivery: {
        inApp: decision.inApp,
        email: emailStatus,
        push: pushStatus,
        pushSentCount,
        pushPrunedCount,
      },
    };
  }

  public async list(
    userId: string,
    query: ListNotificationsQuery,
  ): Promise<NotificationListResponse> {
    const result = await notificationRepository.listFiltered(userId, query);
    return {
      items: result.items.map(toNotificationDTO),
      unreadCount: result.unreadCount,
      total: result.total,
      nextCursor: result.nextCursor,
      hasMore: result.hasMore,
    };
  }

  public async getUnreadCount(userId: string): Promise<number> {
    const cacheKey = CACHE_KEYS.NOTIFICATIONS_UNREAD_COUNT(userId);
    const cached = await cacheGet<number>(cacheKey);
    if (typeof cached === 'number') {
      return cached;
    }
    const count = await notificationRepository.countUnread(userId);
    await cacheSet(cacheKey, count, CACHE_TTL_SECONDS.NOTIFICATIONS_UNREAD);
    return count;
  }

  public async markRead(
    userId: string,
    notificationId: string,
    read: boolean,
  ): Promise<{ notification: NotificationDTO; unreadCount: number }> {
    const updated = await notificationRepository.markReadState(userId, notificationId, read);
    if (!updated) {
      throw new NotFoundError('Notification');
    }

    await cacheDelete(CACHE_KEYS.NOTIFICATIONS_UNREAD_COUNT(userId));
    const unreadCount = await this.getUnreadCount(userId);
    publishNotificationEvent(userId, { event: 'unread_count', unreadCount });

    return {
      notification: toNotificationDTO(updated),
      unreadCount,
    };
  }

  public async markAllRead(
    userId: string,
    type?: NotificationDocument['type'],
  ): Promise<{ modifiedCount: number; unreadCount: number }> {
    const modifiedCount = await notificationRepository.markAllRead(userId, type);
    await cacheDelete(CACHE_KEYS.NOTIFICATIONS_UNREAD_COUNT(userId));
    const unreadCount = await this.getUnreadCount(userId);
    publishNotificationEvent(userId, { event: 'unread_count', unreadCount });

    return { modifiedCount, unreadCount };
  }

  public async delete(
    userId: string,
    notificationId: string,
  ): Promise<{ deleted: boolean; unreadCount: number }> {
    const deleted = await notificationRepository.softDeleteNotification(userId, notificationId);
    if (!deleted) {
      throw new NotFoundError('Notification');
    }

    await cacheDelete(CACHE_KEYS.NOTIFICATIONS_UNREAD_COUNT(userId));
    const unreadCount = await this.getUnreadCount(userId);
    publishNotificationEvent(userId, { event: 'unread_count', unreadCount });

    return { deleted: true, unreadCount };
  }

  public async listPushSubscriptions(userId: string): Promise<PushSubscriptionDTO[]> {
    await connectToDatabase();
    const docs = await pushSubscriptionRepository.listActiveByUserId(userId);
    return docs.map(toPushSubscriptionDTO);
  }

  public async subscribePush(
    userId: string,
    input: PushSubscribeInput,
    userAgent: string,
  ): Promise<PushSubscriptionDTO> {
    await connectToDatabase();
    const safeEndpoint = validatePushEndpointUrl(input.endpoint);
    const doc = await pushSubscriptionRepository.upsertSubscription(userId, {
      endpoint: safeEndpoint,
      keys: input.keys,
      userAgent,
      deviceLabel: input.deviceLabel || parseDeviceLabel(userAgent),
    });
    return toPushSubscriptionDTO(doc);
  }

  public async unsubscribePush(userId: string, endpoint: string): Promise<{ removed: boolean }> {
    await connectToDatabase();
    const removed = await pushSubscriptionRepository.softDeleteByEndpoint(userId, endpoint);
    return { removed };
  }

  /**
   * Sends a unified test notification (in-app + Web Push when subscribed) for Settings verification.
   */
  public async sendTestNotification(userId: string): Promise<{
    sent: number;
    pruned: number;
    notification: NotificationDTO | null;
  }> {
    const result = await this.notify(userId, {
      type: 'system',
      severity: 'success',
      title: 'FinFlow Notifications Active',
      body: 'In-app alerts and connected Web Push devices are working properly. You can adjust channels or quiet hours anytime.',
      link: `${ROUTES.SETTINGS}?tab=notifications`,
      forceChannels: {
        inApp: true,
        email: false,
        push: true,
      },
    });

    return {
      sent: result.delivery.pushSentCount,
      pruned: result.delivery.pushPrunedCount,
      notification: result.notification,
    };
  }

  /**
   * Idempotent cron job for daily batched email digests and weekly financial summaries.
   * When `mode` is `'auto'`, runs daily digest every day and weekly summary on Mondays (UTC).
   */
  public async runDigestCron(
    requestedMode: 'daily' | 'weekly' | 'auto' = 'auto',
    now: Date = new Date(),
  ): Promise<DigestCronSummaryDTO> {
    await connectToDatabase();
    const runDaily = requestedMode === 'daily' || requestedMode === 'auto';
    const isMondayUtc = now.getUTCDay() === 1;
    const runWeekly = requestedMode === 'weekly' || (requestedMode === 'auto' && isMondayUtc);
    const effectiveMode: DigestCronSummaryDTO['mode'] =
      runDaily && runWeekly ? 'both' : runWeekly ? 'weekly' : 'daily';

    const smtpReady = isSmtpConfigured();
    let dailyUsersEmailed = 0;
    let dailyItemsDigested = 0;
    let weeklyUsersEmailed = 0;

    const appUrl = getEnv().APP_URL;

    // 1. Daily batched email digest
    if (runDaily && smtpReady) {
      const lookbackStart = new Date(now.getTime() - 36 * 60 * 60 * 1000);
      const pending = await notificationRepository.findBatchedEmailPending(lookbackStart, 2000);

      const byUser = new Map<string, NotificationDocument[]>();
      for (const item of pending) {
        const list = byUser.get(item.userId) ?? [];
        if (list.length < NOTIFICATION_LIMITS.DIGEST_MAX_ITEMS_PER_USER) {
          list.push(item);
          byUser.set(item.userId, list);
        }
      }

      const userIds = Array.from(byUser.keys()).slice(0, NOTIFICATION_LIMITS.DIGEST_MAX_USERS_PER_RUN);
      if (userIds.length > 0) {
        const users = await UserModel.find({ _id: { $in: userIds }, deletedAt: null })
          .select({ name: 1, email: 1 })
          .lean<Array<{ _id: unknown; name: string; email: string }>>()
          .exec();
        const userMap = new Map(users.map((u) => [String(u._id), u]));

        const dateLabel = now.toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          timeZone: 'UTC',
        });

        for (const uid of userIds) {
          const user = userMap.get(uid);
          const docs = byUser.get(uid) ?? [];
          if (!user?.email || docs.length === 0) continue;

          const sections = groupNotificationsForDigest(
            docs.map((d) => ({
              id: String(d._id),
              type: d.type,
              title: d.title,
              body: d.body,
              severity: d.severity,
              link: d.link,
              createdAt: new Date(d.createdAt),
            })),
          );

          const template = buildDailyNotificationDigestTemplate({
            userName: user.name,
            dateLabel,
            totalCount: docs.length,
            sections,
            appUrl,
          });

          try {
            await sendEmail({
              to: user.email,
              subject: template.subject,
              html: template.html,
              text: template.text,
            });
            await notificationRepository.markEmailDigested(
              docs.map((d) => String(d._id)),
              now,
            );
            dailyUsersEmailed += 1;
            dailyItemsDigested += docs.length;
          } catch (error) {
            logger.warn('Daily digest email failed for user', { userId: uid, error });
          }
        }
      }
    }

    // 2. Weekly summary digest
    if (runWeekly) {
      const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const weekKey = now.toISOString().slice(0, 10);
      const weekLabel = `${weekStart.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })} – ${now.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}`;

      const settingsDocs = await UserSettingsModel.find({
        deletedAt: null,
        $or: [
          { 'notifications.channels.weeklyReport.inApp': true },
          { 'notifications.channels.weeklyReport.email': true },
          { 'notifications.channels.weeklyReport.push': true },
        ],
      })
        .select({ userId: 1, 'preferences.currency': 1, 'notifications.channels.weeklyReport': 1 })
        .limit(NOTIFICATION_LIMITS.DIGEST_MAX_USERS_PER_RUN)
        .lean<
          Array<{
            userId: string;
            preferences?: { currency?: CurrencyCode };
            notifications?: { channels?: { weeklyReport?: { inApp: boolean; email: boolean; push: boolean } } };
          }>
        >()
        .exec();

      const uids = settingsDocs.map((s) => s.userId);
      const users =
        uids.length > 0
          ? await UserModel.find({ _id: { $in: uids }, deletedAt: null })
              .select({ name: 1, email: 1, currency: 1 })
              .lean<Array<{ _id: unknown; name: string; email: string; currency?: CurrencyCode }>>()
              .exec()
          : [];
      const userMap = new Map(users.map((u) => [String(u._id), u]));

      for (const setting of settingsDocs) {
        const uid = setting.userId;
        const user = userMap.get(uid);
        if (!user) continue;

        try {
          const [incomeAgg, expenseAgg, unreadCount, recentNotifs] = await Promise.all([
            IncomeModel.aggregate<{ total: number }>([
              { $match: { userId: uid, deletedAt: null, date: { $gte: weekStart, $lte: now } } },
              { $group: { _id: null, total: { $sum: '$amount' } } },
            ]).exec(),
            ExpenseModel.aggregate<{ total: number }>([
              { $match: { userId: uid, deletedAt: null, date: { $gte: weekStart, $lte: now } } },
              { $group: { _id: null, total: { $sum: '$amount' } } },
            ]).exec(),
            notificationRepository.countUnread(uid),
            notificationRepository.findRecentByUser(uid, weekStart, 5),
          ]);

          const currency = (setting.preferences?.currency ?? user.currency ?? DEFAULT_CURRENCY) as CurrencyCode;
          const incomeMinor = Math.trunc(incomeAgg[0]?.total ?? 0);
          const expenseMinor = Math.trunc(expenseAgg[0]?.total ?? 0);
          const netMinor = incomeMinor - expenseMinor;

          const formattedIncome = formatMoney(incomeMinor, { currency });
          const formattedExpenses = formatMoney(expenseMinor, { currency });
          const formattedNetSavings = formatMoney(netMinor, { currency });

          const weeklyTemplate = buildWeeklyNotificationSummaryTemplate({
            userName: user.name,
            weekLabel,
            formattedIncome,
            formattedExpenses,
            formattedNetSavings,
            unreadAlertsCount: unreadCount,
            highlights: recentNotifs.map((n) => n.title),
            appUrl,
          });

          const notifyRes = await this.notify(uid, {
            type: 'system',
            severity: netMinor >= 0 ? 'success' : 'warning',
            title: `Weekly Summary (${weekLabel})`,
            body: `Income ${formattedIncome} · Expenses ${formattedExpenses} · Net ${formattedNetSavings}.`,
            link: ROUTES.REPORTS,
            dedupeKey: `weekly-digest:${weekKey}`,
            forceChannels: {
              inApp: setting.notifications?.channels?.weeklyReport?.inApp ?? true,
              email: setting.notifications?.channels?.weeklyReport?.email ?? false,
              push: setting.notifications?.channels?.weeklyReport?.push ?? false,
            },
            emailTemplate: weeklyTemplate,
          });

          if (notifyRes.delivery.email === 'sent') {
            weeklyUsersEmailed += 1;
          }
        } catch (error) {
          logger.warn('Weekly summary digest failed for user', { userId: uid, error });
        }
      }
    }

    return {
      mode: effectiveMode,
      dailyUsersEmailed,
      dailyItemsDigested,
      weeklyUsersEmailed,
      skippedNoSmtp: !smtpReady,
    };
  }
}

export const notificationService = new NotificationService();
