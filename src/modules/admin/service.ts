import mongoose from 'mongoose';
import nodemailer from 'nodemailer';
import { getEnv, getGeminiApiKeys } from '@/config/env';
import {
  ADMIN_LIMITS,
  REGISTERED_CRON_JOB_MAP,
  REGISTERED_CRON_JOBS,
  type InboxItemKind,
} from '@/constants/admin';
import type { AiProviderName } from '@/constants/advisor';
import { CACHE_KEYS } from '@/constants/cache';
import { sendEmail } from '@/lib/email';
import { ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors';
import { connectToDatabase } from '@/lib/mongoose';
import { getRedisClient } from '@/lib/redis';
import { auditService } from '@/modules/activity/service';
import type { UserDocument } from '@/modules/auth/model';
import { authService } from '@/modules/auth/service';
import { ContactMessageModel } from '@/modules/marketing/model';
import { mediaService } from '@/modules/media/service';
import { FeedbackModel } from '@/modules/support/model';
import type { SessionUser } from '@/types/api';
import {
  buildDailySignupSeries,
  computeOverallHealth,
  isAnnouncementCurrentlyActive,
  sanitizeAnnouncementUrl,
} from './calculations';
import { executeRegisteredCronJob, type CronExecutionResult } from './cron-runner';
import { buildInboxReplyEmailTemplate } from './emails';
import { getEffectiveFeatureFlags, invalidateFeatureFlagsCache } from './flags';
import type { AnnouncementDocument, EmailLogDocument } from './model';
import { adminRepository } from './repository';
import type {
  ActiveAnnouncementsResponseDTO,
  AdminAiUsageDTO,
  AdminCronJobStatusDTO,
  AdminCronRunDTO,
  AdminEmailLogDTO,
  AdminEmailLogsQuery,
  AdminEmailLogsResponseDTO,
  AdminGeminiKeyHealthDTO,
  AdminInboxItemDTO,
  AdminInboxQuery,
  AdminInboxReplyInput,
  AdminInboxResponseDTO,
  AdminInboxStatusInput,
  AdminJobsResponseDTO,
  AdminOverviewDTO,
  AdminProviderUsageDTO,
  AdminSystemHealthDTO,
  AdminUserActionInput,
  AdminUserDetailDTO,
  AdminUserListItemDTO,
  AdminUsersListResponseDTO,
  AdminUsersQuery,
  AnnouncementDTO,
  CreateAnnouncementInput,
  FeatureFlagsDTO,
  ServiceHealthCheckDTO,
  UpdateAnnouncementInput,
  UpdateFeatureFlagsInput,
} from './schema';

function toUserListItem(
  user: UserDocument,
  lastLoginAt: Date | null | undefined,
): AdminUserListItemDTO {
  const supportUntil = user.supportAccessExpiresAt ? new Date(user.supportAccessExpiresAt) : null;
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role === 'admin' ? 'admin' : 'user',
    emailVerified: Boolean(user.emailVerified),
    disabled: Boolean(user.disabledAt),
    disabledAt: user.disabledAt ? new Date(user.disabledAt).toISOString() : null,
    disabledReason: user.disabledReason ?? null,
    lastLoginAt: lastLoginAt ? new Date(lastLoginAt).toISOString() : null,
    currency: user.currency,
    supportAccessGranted: Boolean(supportUntil && supportUntil.getTime() > Date.now()),
    createdAt: user.createdAt ? new Date(user.createdAt).toISOString() : new Date().toISOString(),
  };
}

function toEmailLogDTO(doc: EmailLogDocument): AdminEmailLogDTO {
  return {
    id: String(doc._id),
    to: doc.to,
    subject: doc.subject,
    template: doc.template,
    status: doc.status,
    messageId: doc.messageId ?? null,
    errorMessage: doc.errorMessage ?? null,
    retryCount: doc.retryCount ?? 0,
    lastAttemptAt: doc.lastAttemptAt
      ? new Date(doc.lastAttemptAt).toISOString()
      : new Date().toISOString(),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
  };
}

function toAnnouncementDTO(doc: AnnouncementDocument): AnnouncementDTO {
  return {
    id: String(doc._id),
    title: doc.title,
    message: doc.message,
    severity: doc.severity,
    ctaLabel: doc.ctaLabel ?? null,
    ctaUrl: doc.ctaUrl ?? null,
    active: doc.active,
    dismissible: doc.dismissible,
    startsAt: doc.startsAt ? new Date(doc.startsAt).toISOString() : null,
    endsAt: doc.endsAt ? new Date(doc.endsAt).toISOString() : null,
    isLiveNow: isAnnouncementCurrentlyActive(doc),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

async function timedPing(
  service: ServiceHealthCheckDTO['service'],
  label: string,
  fn: () => Promise<{ status: ServiceHealthCheckDTO['status']; detail: string }>,
): Promise<ServiceHealthCheckDTO> {
  const start = Date.now();
  try {
    const result = await Promise.race([
      fn(),
      new Promise<{ status: ServiceHealthCheckDTO['status']; detail: string }>((_, reject) =>
        setTimeout(() => reject(new Error('Health check timed out')), ADMIN_LIMITS.HEALTH_PING_TIMEOUT_MS),
      ),
    ]);
    return {
      service,
      label,
      status: result.status,
      latencyMs: result.status === 'unconfigured' ? null : Date.now() - start,
      detail: result.detail,
      checkedAt: new Date().toISOString(),
    };
  } catch (error) {
    return {
      service,
      label,
      status: 'down',
      latencyMs: Date.now() - start,
      detail: error instanceof Error ? error.message.slice(0, 180) : 'Connection failed',
      checkedAt: new Date().toISOString(),
    };
  }
}

class AdminService {
  async getOverview(): Promise<AdminOverviewDTO> {
    const [userStats, recordsByModule, storage, featureFlags, mediaUsage] = await Promise.all([
      adminRepository.getOverviewUserStats(),
      adminRepository.countRecordsByModule(),
      adminRepository.aggregateStorageUsage(),
      getEffectiveFeatureFlags(),
      mediaService.usage(),
    ]);

    const totalRecords = recordsByModule.reduce((sum, item) => sum + item.count, 0);
    const dailySignups = buildDailySignupSeries(
      userStats.dailyMap,
      ADMIN_LIMITS.DAILY_SIGNUP_WINDOW_DAYS,
    );

    return {
      stats: {
        totalUsers: userStats.totalUsers,
        activeUsers7d: userStats.activeUsers7d,
        newUsersToday: userStats.newUsersToday,
        newUsers7d: userStats.newUsers7d,
        disabledUsers: userStats.disabledUsers,
        totalRecords,
        storageBytes: Math.max(storage.bytes, mediaUsage.planUsedBytes),
        storageDocumentCount: storage.documentCount,
        openInboxCount: userStats.openInboxCount,
        activeSubscribers: userStats.activeSubscribers,
      },
      dailySignups,
      recordsByModule,
      featureFlags,
      mediaUsage,
      generatedAt: new Date().toISOString(),
    };
  }

  async listUsers(query: AdminUsersQuery): Promise<AdminUsersListResponseDTO> {
    const { users, total, lastLoginMap, counts } = await adminRepository.listUsers(query);
    return {
      items: users.map((u) => toUserListItem(u, lastLoginMap.get(String(u._id)))),
      total,
      counts,
    };
  }

  async getUserDetail(userId: string): Promise<AdminUserDetailDTO> {
    const user = await adminRepository.findUserById(userId);
    if (!user) {
      throw new NotFoundError('User');
    }

    const [moduleCounts, storage, activeSessionsCount, lastLoginAt] = await Promise.all([
      adminRepository.countRecordsByModule(userId),
      adminRepository.aggregateStorageUsage(userId),
      adminRepository.countActiveSessionsForUser(userId),
      adminRepository.getLastLoginForUser(userId),
    ]);

    const base = toUserListItem(user, lastLoginAt);
    return {
      ...base,
      timezone: user.timezone,
      activeSessionsCount,
      storageBytes: storage.bytes,
      moduleCounts,
      privacyNotice: base.supportAccessGranted
        ? 'Temporary support access is active for this account.'
        : 'Privacy protected: only aggregate record counts are shown. Raw balances and transactions are hidden unless the user grants temporary support access.',
    };
  }

  async performUserAction(
    admin: SessionUser,
    targetUserId: string,
    input: AdminUserActionInput,
  ): Promise<{ message: string; user: AdminUserDetailDTO }> {
    const target = await adminRepository.findUserById(targetUserId);
    if (!target) {
      throw new NotFoundError('User');
    }

    if (targetUserId === admin.id && (input.action === 'disable' || input.action === 'force_logout')) {
      throw new ForbiddenError('You cannot disable or force-logout your own active admin account.');
    }

    let message = 'Action completed';

    if (input.action === 'disable') {
      await adminRepository.setUserDisabled(targetUserId, true, input.reason);
      message = `Disabled ${target.email} and revoked active sessions.`;
    } else if (input.action === 'enable') {
      await adminRepository.setUserDisabled(targetUserId, false);
      message = `Re-enabled ${target.email}.`;
    } else if (input.action === 'force_logout') {
      const revoked = await adminRepository.forceLogoutUser(targetUserId);
      message = `Forced logout for ${target.email} (${revoked} active session${revoked === 1 ? '' : 's'} revoked).`;
    } else if (input.action === 'resend_verification') {
      if (target.emailVerified) {
        throw new ValidationError('This user email is already verified.');
      }
      await authService.resendVerification({ email: target.email });
      message = `Sent a fresh verification link to ${target.email}.`;
    }

    await auditService.record({
      userId: admin.id,
      entity: 'admin_user',
      entityId: targetUserId,
      entityLabel: `Admin ${input.action} on ${target.email}`,
      action: 'update',
      before: { disabled: Boolean(target.disabledAt), emailVerified: Boolean(target.emailVerified) },
      after: { action: input.action, reason: input.reason ?? null },
    });

    const updated = await this.getUserDetail(targetUserId);
    return { message, user: updated };
  }

  async deleteUserOnRequest(admin: SessionUser, targetUserId: string): Promise<{ deleted: true }> {
    if (targetUserId === admin.id) {
      throw new ForbiddenError('You cannot delete your own active admin account from the panel.');
    }
    const target = await adminRepository.findUserById(targetUserId);
    if (!target) {
      throw new NotFoundError('User');
    }

    await adminRepository.softDeleteUserOnRequest(targetUserId);

    await auditService.record({
      userId: admin.id,
      entity: 'admin_user',
      entityId: targetUserId,
      entityLabel: `Deleted user ${target.email} on request`,
      action: 'delete',
      before: { email: target.email, role: target.role },
      after: { deletedOnRequest: true },
    });

    return { deleted: true };
  }

  async getAiUsage(): Promise<AdminAiUsageDTO> {
    const month = new Date().toISOString().slice(0, 7);
    const env = getEnv();
    const geminiKeysList = getGeminiApiKeys();
    const redis = getRedisClient();

    const [{ providerRows, geminiKeyRows, userRows, userMap }, keyCooldowns] = await Promise.all([
      adminRepository.getAiUsageAggregates(month),
      Promise.all(
        Array.from({ length: 6 }, async (_, idx) => {
          const configured = idx < geminiKeysList.length;
          if (!configured) {
            return { keyIndex: idx, configured: false, cooldownTtlSeconds: 0 };
          }
          if (!redis) {
            return { keyIndex: idx, configured: true, cooldownTtlSeconds: 0 };
          }
          try {
            const key = CACHE_KEYS.AI_GEMINI_COOLDOWN(idx);
            const [flag, ttl] = await Promise.all([redis.get<string>(key), redis.ttl(key)]);
            const ttlSec = flag && typeof ttl === 'number' && ttl > 0 ? ttl : 0;
            return { keyIndex: idx, configured: true, cooldownTtlSeconds: ttlSec };
          } catch {
            return { keyIndex: idx, configured: true, cooldownTtlSeconds: 0 };
          }
        }),
      ),
    ]);

    const keyStatsMap = new Map(geminiKeyRows.map((row) => [row._id, row]));
    const geminiKeys: AdminGeminiKeyHealthDTO[] = keyCooldowns.map((entry) => {
      const stats = keyStatsMap.get(entry.keyIndex);
      const status: AdminGeminiKeyHealthDTO['status'] = !entry.configured
        ? 'unconfigured'
        : entry.cooldownTtlSeconds > 0
          ? 'cooldown'
          : 'healthy';
      return {
        keyIndex: entry.keyIndex,
        label: `Gemini Key #${entry.keyIndex + 1}`,
        configured: entry.configured,
        status,
        cooldownTtlSeconds: entry.cooldownTtlSeconds,
        recentCalls: stats?.calls ?? 0,
        recentFailures: stats?.failures ?? 0,
      };
    });

    const providerConfigured: Record<AiProviderName, boolean> = {
      gemini: geminiKeysList.length > 0,
      grok: Boolean(env.GROK_API_KEY),
      nvidia: Boolean(env.NVIDIA_API_KEY),
    };

    const providerRowMap = new Map(providerRows.map((row) => [row._id, row]));
    const providers: AdminProviderUsageDTO[] = (['gemini', 'grok', 'nvidia'] as const).map(
      (provider) => {
        const row = providerRowMap.get(provider);
        return {
          provider,
          configured: providerConfigured[provider],
          calls: row?.calls ?? 0,
          cachedCalls: row?.cachedCalls ?? 0,
          failures: row?.failures ?? 0,
          avgDurationMs: Math.round(row?.avgDurationMs ?? 0),
          estimatedCostUsd: Number((row?.estimatedCostUsd ?? 0).toFixed(4)),
        };
      },
    );

    const totalCalls = providers.reduce((s, p) => s + p.calls, 0);
    const cachedCalls = providers.reduce((s, p) => s + p.cachedCalls, 0);
    const failedCalls = providers.reduce((s, p) => s + p.failures, 0);
    const estimatedCostUsd = Number(
      providers.reduce((s, p) => s + p.estimatedCostUsd, 0).toFixed(4),
    );
    const failureRatePercent =
      totalCalls > 0 ? Number(((failedCalls / totalCalls) * 100).toFixed(1)) : 0;

    const perUserUsage = userRows.map((row) => {
      const u = userMap.get(row._id);
      return {
        userId: row._id,
        userName: u?.name ?? 'Deleted / Unknown User',
        userEmail: u?.email ?? row._id,
        callsThisMonth: row.calls,
        failuresThisMonth: row.failures,
        estimatedCostUsd: Number((row.estimatedCostUsd ?? 0).toFixed(4)),
        lastUsedAt: row.lastUsedAt ? new Date(row.lastUsedAt).toISOString() : null,
      };
    });

    return {
      month,
      totals: {
        totalCalls,
        cachedCalls,
        failedCalls,
        failureRatePercent,
        estimatedCostUsd,
        healthyGeminiKeys: geminiKeys.filter((k) => k.status === 'healthy').length,
        totalGeminiKeys: geminiKeysList.length,
      },
      providers,
      geminiKeys,
      perUserUsage,
    };
  }

  async getJobsStatus(): Promise<AdminJobsResponseDTO> {
    const { latestByJob, recentRuns } = await adminRepository.listCronRuns(40);

    const jobs: AdminCronJobStatusDTO[] = REGISTERED_CRON_JOBS.map((def) => {
      const latest = latestByJob.get(def.key);
      return {
        key: def.key,
        name: def.name,
        path: def.path,
        schedule: def.schedule,
        description: def.description,
        lastStatus: latest?.status ?? 'never',
        lastRunAt: latest?.startedAt ? new Date(latest.startedAt).toISOString() : null,
        lastDurationMs: latest?.durationMs ?? null,
        lastTrigger: latest?.trigger ?? null,
        lastSummary: latest?.summary ?? null,
        lastError: latest?.errorMessage ?? null,
      };
    });

    const formattedRuns: AdminCronRunDTO[] = recentRuns.map((run) => ({
      id: String(run._id),
      jobKey: run.jobKey,
      jobName: REGISTERED_CRON_JOB_MAP.get(run.jobKey)?.name ?? run.jobKey,
      status: run.status,
      trigger: run.trigger,
      durationMs: run.durationMs,
      summary: run.summary ?? null,
      errorMessage: run.errorMessage ?? null,
      startedAt: run.startedAt ? new Date(run.startedAt).toISOString() : new Date().toISOString(),
      finishedAt: run.finishedAt ? new Date(run.finishedAt).toISOString() : null,
    }));

    return { jobs, recentRuns: formattedRuns };
  }

  async triggerCronJob(admin: SessionUser, jobKey: string): Promise<CronExecutionResult> {
    const result = await executeRegisteredCronJob(jobKey, {
      trigger: 'manual',
      triggeredBy: admin.id,
    });

    await auditService.record({
      userId: admin.id,
      entity: 'cron_job',
      entityId: jobKey,
      entityLabel: `Manual trigger: ${jobKey}`,
      action: 'update',
      after: {
        status: result.status,
        durationMs: result.durationMs,
        summary: result.summary,
      },
    });

    return result;
  }

  async listEmailLogs(query: AdminEmailLogsQuery): Promise<AdminEmailLogsResponseDTO> {
    const { items, stats } = await adminRepository.listEmailLogs(query);
    return {
      stats,
      items: items.map(toEmailLogDTO),
    };
  }

  async retryEmailLog(admin: SessionUser, logId: string): Promise<AdminEmailLogDTO> {
    const existing = await adminRepository.findEmailLogById(logId);
    if (!existing) {
      throw new NotFoundError('Email log');
    }

    const env = getEnv();
    const replyTemplate = buildInboxReplyEmailTemplate({
      recipientName: existing.to.split('@')[0] || 'FinFlow Member',
      subject: existing.subject,
      replyMessage:
        'This is a retried delivery for a previous FinFlow notification that encountered a temporary mail transport issue.',
      originalSummary: existing.subject,
      appUrl: env.APP_URL,
    });

    try {
      const sent = await sendEmail({
        to: existing.to,
        subject: replyTemplate.subject,
        html: replyTemplate.html,
        text: replyTemplate.text,
        skipAuditLog: true,
      });
      const updated = await adminRepository.updateEmailLogRetry(logId, {
        status: 'sent',
        messageId: sent.messageId,
        errorMessage: null,
      });

      await auditService.record({
        userId: admin.id,
        entity: 'email_log',
        entityId: logId,
        entityLabel: `Retried email: ${existing.subject}`,
        action: 'update',
        before: { status: existing.status, retryCount: existing.retryCount },
        after: { status: 'sent', retryCount: existing.retryCount + 1 },
      });

      return toEmailLogDTO(updated ?? existing);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : 'SMTP delivery failed';
      const updated = await adminRepository.updateEmailLogRetry(logId, {
        status: 'failed',
        messageId: null,
        errorMessage: errMsg,
      });

      await auditService.record({
        userId: admin.id,
        entity: 'email_log',
        entityId: logId,
        entityLabel: `Retry failed: ${existing.subject}`,
        action: 'update',
        before: { status: existing.status },
        after: { status: 'failed', errorMessage: errMsg },
      });

      return toEmailLogDTO(updated ?? existing);
    }
  }

  async listInbox(query: AdminInboxQuery): Promise<AdminInboxResponseDTO> {
    const { contacts, feedbacks } = await adminRepository.listInboxRaw();

    const combined: AdminInboxItemDTO[] = [
      ...contacts.map((c) => ({
        id: String(c._id),
        kind: 'contact' as const,
        senderName: c.name,
        senderEmail: c.email,
        subject: c.subject,
        message: c.message,
        subType: 'contact',
        currentPage: '/contact',
        appVersion: null,
        hasScreenshot: false,
        status: c.status,
        repliedAt: c.status === 'replied' && c.updatedAt ? new Date(c.updatedAt).toISOString() : null,
        createdAt: c.createdAt ? new Date(c.createdAt).toISOString() : new Date().toISOString(),
      })),
      ...feedbacks.map((f) => ({
        id: String(f._id),
        kind: 'feedback' as const,
        senderName: f.userName,
        senderEmail: f.userEmail,
        subject: `[${f.type.toUpperCase()}] In-app feedback from ${f.currentPage}`,
        message: f.message,
        subType: f.type,
        currentPage: f.currentPage,
        appVersion: f.appVersion,
        hasScreenshot: Boolean(f.screenshot),
        status: f.status,
        repliedAt: null,
        createdAt: f.createdAt ? new Date(f.createdAt).toISOString() : new Date().toISOString(),
      })),
    ];

    combined.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const openCount = combined.filter(
      (i) => i.status !== 'resolved' && i.status !== 'replied',
    ).length;
    const resolvedCount = combined.length - openCount;

    let filtered = combined;
    if (query.kind !== 'all') {
      filtered = filtered.filter((i) => i.kind === query.kind);
    }
    if (query.status !== 'all') {
      if (query.status === 'open') {
        filtered = filtered.filter((i) => i.status !== 'resolved' && i.status !== 'replied');
      } else if (query.status === 'closed') {
        filtered = filtered.filter((i) => i.status === 'resolved' || i.status === 'replied');
      } else {
        filtered = filtered.filter((i) => i.status === query.status);
      }
    }
    if (query.search && query.search.trim().length > 0) {
      const q = query.search.trim().toLowerCase();
      filtered = filtered.filter(
        (i) =>
          i.senderName.toLowerCase().includes(q) ||
          i.senderEmail.toLowerCase().includes(q) ||
          i.subject.toLowerCase().includes(q) ||
          i.message.toLowerCase().includes(q),
      );
    }

    return {
      stats: {
        total: combined.length,
        openCount,
        contactCount: contacts.length,
        feedbackCount: feedbacks.length,
        resolvedCount,
      },
      items: filtered,
    };
  }

  async updateInboxStatus(
    admin: SessionUser,
    kind: InboxItemKind,
    id: string,
    input: AdminInboxStatusInput,
  ): Promise<{ id: string; kind: InboxItemKind; status: string }> {
    await connectToDatabase();
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new NotFoundError('Inbox item');
    }

    if (kind === 'contact') {
      const mappedStatus = input.status === 'resolved' ? 'replied' : input.status;
      const doc = await ContactMessageModel.findOneAndUpdate(
        { _id: id, deletedAt: null },
        { $set: { status: mappedStatus } },
        { new: true },
      )
        .lean()
        .exec();
      if (!doc) throw new NotFoundError('Contact message');

      await auditService.record({
        userId: admin.id,
        entity: 'inbox',
        entityId: id,
        entityLabel: `Contact status -> ${mappedStatus}`,
        action: 'update',
        after: { kind, status: mappedStatus },
      });

      return { id, kind, status: mappedStatus };
    }

    const mappedFeedbackStatus = input.status === 'replied' ? 'resolved' : input.status;
    const doc = await FeedbackModel.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { $set: { status: mappedFeedbackStatus } },
      { new: true },
    )
      .lean()
      .exec();
    if (!doc) throw new NotFoundError('Feedback entry');

    await auditService.record({
      userId: admin.id,
      entity: 'inbox',
      entityId: id,
      entityLabel: `Feedback status -> ${mappedFeedbackStatus}`,
      action: 'update',
      after: { kind, status: mappedFeedbackStatus },
    });

    return { id, kind, status: mappedFeedbackStatus };
  }

  async replyToInboxItem(
    admin: SessionUser,
    kind: InboxItemKind,
    id: string,
    input: AdminInboxReplyInput,
  ): Promise<{ id: string; kind: InboxItemKind; sent: boolean; status: string }> {
    await connectToDatabase();
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new NotFoundError('Inbox item');
    }

    let recipientEmail = '';
    let recipientName = '';
    let originalSummary = '';

    if (kind === 'contact') {
      const doc = await ContactMessageModel.findOne({ _id: id, deletedAt: null }).lean().exec();
      if (!doc) throw new NotFoundError('Contact message');
      recipientEmail = doc.email;
      recipientName = doc.name;
      originalSummary = doc.subject;
    } else {
      const doc = await FeedbackModel.findOne({ _id: id, deletedAt: null }).lean().exec();
      if (!doc) throw new NotFoundError('Feedback entry');
      recipientEmail = doc.userEmail;
      recipientName = doc.userName;
      originalSummary = doc.message;
    }

    const env = getEnv();
    const template = buildInboxReplyEmailTemplate({
      recipientName,
      subject: input.subject,
      replyMessage: input.message,
      originalSummary,
      appUrl: env.APP_URL,
    });

    await sendEmail({
      to: recipientEmail,
      subject: template.subject,
      html: template.html,
      text: template.text,
      templateName: `admin_reply_${kind}`,
    });

    let nextStatus = kind === 'contact' ? 'replied' : 'resolved';
    if (!input.markResolved) {
      nextStatus = 'reviewed';
    }

    if (kind === 'contact') {
      await ContactMessageModel.updateOne({ _id: id }, { $set: { status: nextStatus } }).exec();
    } else {
      await FeedbackModel.updateOne({ _id: id }, { $set: { status: nextStatus } }).exec();
    }

    await auditService.record({
      userId: admin.id,
      entity: 'inbox',
      entityId: id,
      entityLabel: `Replied to ${kind} from ${recipientEmail}`,
      action: 'update',
      after: { kind, subject: input.subject, status: nextStatus },
    });

    return { id, kind, sent: true, status: nextStatus };
  }

  async getFeatureFlags(): Promise<FeatureFlagsDTO> {
    return getEffectiveFeatureFlags();
  }

  async updateFeatureFlags(
    admin: SessionUser,
    input: UpdateFeatureFlagsInput,
  ): Promise<FeatureFlagsDTO> {
    const before = await getEffectiveFeatureFlags();
    const updated = await adminRepository.upsertFeatureFlags(input, admin.email);
    await invalidateFeatureFlagsCache();

    const dto: FeatureFlagsDTO = {
      showPricingPage: updated.showPricingPage,
      signupsOpen: updated.signupsOpen,
      aiEnabled: updated.aiEnabled,
      maintenanceMode: updated.maintenanceMode,
      maintenanceMessage: updated.maintenanceMessage,
      updatedBy: updated.updatedBy ?? admin.email,
      updatedAt:
        updated.updatedAt instanceof Date
          ? updated.updatedAt.toISOString()
          : new Date().toISOString(),
    };

    await auditService.record({
      userId: admin.id,
      entity: 'feature_flags',
      entityId: 'global',
      entityLabel: 'System feature flags updated',
      action: 'update',
      before: {
        showPricingPage: before.showPricingPage,
        signupsOpen: before.signupsOpen,
        aiEnabled: before.aiEnabled,
        maintenanceMode: before.maintenanceMode,
      },
      after: {
        showPricingPage: dto.showPricingPage,
        signupsOpen: dto.signupsOpen,
        aiEnabled: dto.aiEnabled,
        maintenanceMode: dto.maintenanceMode,
      },
    });

    return dto;
  }

  async getSystemHealth(): Promise<AdminSystemHealthDTO> {
    const env = getEnv();
    const geminiKeys = getGeminiApiKeys();

    const checks = await Promise.all([
      timedPing('mongodb', 'MongoDB Atlas', async () => {
        if (!env.MONGODB_URI) {
          return { status: 'unconfigured', detail: 'MONGODB_URI is not set.' };
        }
        await connectToDatabase();
        const db = mongoose.connection.db;
        if (!db) return { status: 'down', detail: 'Database handle unavailable.' };
        await db.admin().command({ ping: 1 });
        return { status: 'healthy', detail: `Connected to ${db.databaseName}` };
      }),

      timedPing('redis', 'Upstash Redis', async () => {
        const redis = getRedisClient();
        if (!redis) {
          return { status: 'unconfigured', detail: 'UPSTASH_REDIS_REST_URL/TOKEN not set.' };
        }
        const pong = await redis.ping();
        return {
          status: pong === 'PONG' ? 'healthy' : 'degraded',
          detail: `PING responded: ${String(pong)}`,
        };
      }),

      timedPing('smtp', 'SMTP Email Transport', async () => {
        if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
          return { status: 'unconfigured', detail: 'SMTP_HOST/USER/PASS not configured.' };
        }
        const transporter = nodemailer.createTransport({
          host: env.SMTP_HOST,
          port: env.SMTP_PORT,
          secure: env.SMTP_PORT === 465,
          auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
          connectionTimeout: 4000,
        });
        await transporter.verify();
        return { status: 'healthy', detail: `Verified ${env.SMTP_HOST}:${env.SMTP_PORT}` };
      }),

      timedPing('gemini', 'Google Gemini AI', async () => {
        if (geminiKeys.length === 0) {
          return { status: 'unconfigured', detail: 'No GEMINI_API_KEY(S) configured.' };
        }
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?pageSize=1&key=${encodeURIComponent(geminiKeys[0])}`,
          { method: 'GET' },
        );
        if (res.ok) {
          return {
            status: 'healthy',
            detail: `${geminiKeys.length} key${geminiKeys.length === 1 ? '' : 's'} configured · API reachable`,
          };
        }
        return {
          status: res.status === 429 ? 'degraded' : 'down',
          detail: `HTTP ${res.status} from Gemini API`,
        };
      }),

      timedPing('grok', 'xAI Grok', async () => {
        if (!env.GROK_API_KEY) {
          return { status: 'unconfigured', detail: 'GROK_API_KEY not configured.' };
        }
        const res = await fetch('https://api.x.ai/v1/models', {
          headers: { Authorization: `Bearer ${env.GROK_API_KEY}` },
        });
        return res.ok
          ? { status: 'healthy', detail: 'xAI models endpoint reachable' }
          : { status: res.status === 429 ? 'degraded' : 'down', detail: `HTTP ${res.status}` };
      }),

      timedPing('nvidia', 'NVIDIA NIM', async () => {
        if (!env.NVIDIA_API_KEY) {
          return { status: 'unconfigured', detail: 'NVIDIA_API_KEY not configured.' };
        }
        const res = await fetch('https://integrate.api.nvidia.com/v1/models', {
          headers: { Authorization: `Bearer ${env.NVIDIA_API_KEY}` },
        });
        return res.ok
          ? { status: 'healthy', detail: 'NVIDIA NIM endpoint reachable' }
          : { status: res.status === 429 ? 'degraded' : 'down', detail: `HTTP ${res.status}` };
      }),
    ]);

    return {
      overall: computeOverallHealth(checks.map((c) => c.status)),
      checkedAt: new Date().toISOString(),
      nodeVersion: process.version,
      uptimeSeconds: Math.floor(process.uptime()),
      checks,
    };
  }

  async listAnnouncements(): Promise<AnnouncementDTO[]> {
    const docs = await adminRepository.listAnnouncements(false);
    return docs.map(toAnnouncementDTO);
  }

  async getActiveAnnouncementsForUsers(): Promise<ActiveAnnouncementsResponseDTO> {
    const [docs, flags] = await Promise.all([
      adminRepository.listAnnouncements(true),
      getEffectiveFeatureFlags(),
    ]);
    const live = docs.filter((doc) => isAnnouncementCurrentlyActive(doc)).map(toAnnouncementDTO);

    return {
      announcements: live,
      maintenanceMode: flags.maintenanceMode,
      maintenanceMessage: flags.maintenanceMessage,
    };
  }

  async createAnnouncement(
    admin: SessionUser,
    input: CreateAnnouncementInput,
  ): Promise<AnnouncementDTO> {
    const created = await adminRepository.createAnnouncement({
      title: input.title,
      message: input.message,
      severity: input.severity,
      ctaLabel: input.ctaLabel?.trim() || null,
      ctaUrl: sanitizeAnnouncementUrl(input.ctaUrl),
      active: input.active,
      dismissible: input.dismissible,
      startsAt: input.startsAt ? new Date(input.startsAt) : null,
      endsAt: input.endsAt ? new Date(input.endsAt) : null,
      createdBy: admin.email,
    });

    await auditService.record({
      userId: admin.id,
      entity: 'announcement',
      entityId: String(created._id),
      entityLabel: created.title,
      action: 'create',
      after: { title: created.title, severity: created.severity, active: created.active },
    });

    return toAnnouncementDTO(created);
  }

  async updateAnnouncement(
    admin: SessionUser,
    id: string,
    input: UpdateAnnouncementInput,
  ): Promise<AnnouncementDTO> {
    const patch: Record<string, unknown> = {};
    if (input.title !== undefined) patch.title = input.title;
    if (input.message !== undefined) patch.message = input.message;
    if (input.severity !== undefined) patch.severity = input.severity;
    if (input.ctaLabel !== undefined) patch.ctaLabel = input.ctaLabel?.trim() || null;
    if (input.ctaUrl !== undefined) patch.ctaUrl = sanitizeAnnouncementUrl(input.ctaUrl);
    if (input.active !== undefined) patch.active = input.active;
    if (input.dismissible !== undefined) patch.dismissible = input.dismissible;
    if (input.startsAt !== undefined) patch.startsAt = input.startsAt ? new Date(input.startsAt) : null;
    if (input.endsAt !== undefined) patch.endsAt = input.endsAt ? new Date(input.endsAt) : null;

    const updated = await adminRepository.updateAnnouncement(id, patch);
    if (!updated) {
      throw new NotFoundError('Announcement');
    }

    await auditService.record({
      userId: admin.id,
      entity: 'announcement',
      entityId: id,
      entityLabel: updated.title,
      action: 'update',
      after: patch,
    });

    return toAnnouncementDTO(updated);
  }

  async deleteAnnouncement(admin: SessionUser, id: string): Promise<{ deleted: true }> {
    const deleted = await adminRepository.softDeleteAnnouncement(id);
    if (!deleted) {
      throw new NotFoundError('Announcement');
    }

    await auditService.record({
      userId: admin.id,
      entity: 'announcement',
      entityId: id,
      entityLabel: deleted.title,
      action: 'delete',
      before: { title: deleted.title, active: deleted.active },
    });

    return { deleted: true };
  }
}

export const adminService = new AdminService();
