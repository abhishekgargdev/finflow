import { z } from 'zod';
import {
  ANNOUNCEMENT_SEVERITIES,
  CRON_RUN_STATUSES,
  EMAIL_LOG_STATUSES,
  INBOX_ITEM_KINDS,
  USER_ROLES,
  type AnnouncementSeverity,
  type CronRunStatus,
  type EmailLogStatus,
  type InboxItemKind,
  type UserRole,
} from '@/constants/admin';
import type { AiProviderName } from '@/constants/advisor';
import type { MediaUsageDTO } from '@/modules/media/schema';

export const adminUsersQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(['all', 'active', 'disabled', 'unverified']).default('all'),
  role: z.enum(['all', 'user', 'admin']).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type AdminUsersQuery = z.infer<typeof adminUsersQuerySchema>;

export const adminUserActionSchema = z.object({
  action: z.enum(['disable', 'enable', 'force_logout', 'resend_verification']),
  reason: z.string().trim().max(240).optional(),
});
export type AdminUserActionInput = z.infer<typeof adminUserActionSchema>;

export const adminEmailLogsQuerySchema = z.object({
  status: z.enum(['all', ...EMAIL_LOG_STATUSES]).default('all'),
  search: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});
export type AdminEmailLogsQuery = z.infer<typeof adminEmailLogsQuerySchema>;

export const adminInboxQuerySchema = z.object({
  kind: z.enum(['all', ...INBOX_ITEM_KINDS]).default('all'),
  status: z.string().trim().max(40).default('all'),
  search: z.string().trim().max(120).optional(),
});
export type AdminInboxQuery = z.infer<typeof adminInboxQuerySchema>;

export const adminInboxStatusSchema = z.object({
  status: z.enum(['new', 'reviewed', 'replied', 'resolved']),
});
export type AdminInboxStatusInput = z.infer<typeof adminInboxStatusSchema>;

export const adminInboxReplySchema = z.object({
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(5).max(4000),
  markResolved: z.boolean().default(true),
});
export type AdminInboxReplyInput = z.infer<typeof adminInboxReplySchema>;

export const updateFeatureFlagsSchema = z.object({
  showPricingPage: z.boolean().optional(),
  signupsOpen: z.boolean().optional(),
  aiEnabled: z.boolean().optional(),
  maintenanceMode: z.boolean().optional(),
  maintenanceMessage: z.string().trim().min(5).max(320).optional(),
});
export type UpdateFeatureFlagsInput = z.infer<typeof updateFeatureFlagsSchema>;

export const createAnnouncementSchema = z.object({
  title: z.string().trim().min(3).max(120),
  message: z.string().trim().min(5).max(500),
  severity: z.enum(ANNOUNCEMENT_SEVERITIES).default('info'),
  ctaLabel: z.string().trim().max(40).optional().nullable(),
  ctaUrl: z
    .string()
    .trim()
    .max(300)
    .optional()
    .nullable()
    .refine(
      (val) => !val || val.startsWith('/') || /^https?:\/\//i.test(val),
      'CTA URL must be a relative path or http(s) URL',
    ),
  active: z.boolean().default(true),
  dismissible: z.boolean().default(true),
  startsAt: z.string().datetime().optional().nullable(),
  endsAt: z.string().datetime().optional().nullable(),
});
export type CreateAnnouncementInput = z.infer<typeof createAnnouncementSchema>;

export const updateAnnouncementSchema = createAnnouncementSchema.partial();
export type UpdateAnnouncementInput = z.infer<typeof updateAnnouncementSchema>;

// --- DTOs ---

export interface AdminDailySignupPointDTO {
  date: string;
  label: string;
  count: number;
}

export interface AdminModuleRecordCountDTO {
  module: string;
  label: string;
  count: number;
}

export interface AdminOverviewDTO {
  stats: {
    totalUsers: number;
    activeUsers7d: number;
    newUsersToday: number;
    newUsers7d: number;
    disabledUsers: number;
    totalRecords: number;
    storageBytes: number;
    storageDocumentCount: number;
    openInboxCount: number;
    activeSubscribers: number;
  };
  dailySignups: AdminDailySignupPointDTO[];
  recordsByModule: AdminModuleRecordCountDTO[];
  featureFlags: FeatureFlagsDTO;
  mediaUsage: MediaUsageDTO;
  generatedAt: string;
}

export interface AdminUserListItemDTO {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  emailVerified: boolean;
  disabled: boolean;
  disabledAt: string | null;
  disabledReason: string | null;
  lastLoginAt: string | null;
  currency: string;
  supportAccessGranted: boolean;
  createdAt: string;
}

export interface AdminUsersListResponseDTO {
  items: AdminUserListItemDTO[];
  total: number;
  counts: {
    total: number;
    active: number;
    disabled: number;
    unverified: number;
    admins: number;
  };
}

export interface AdminUserDetailDTO extends AdminUserListItemDTO {
  timezone: string;
  activeSessionsCount: number;
  storageBytes: number;
  moduleCounts: AdminModuleRecordCountDTO[];
  privacyNotice: string;
}

export interface AdminGeminiKeyHealthDTO {
  keyIndex: number;
  label: string;
  configured: boolean;
  status: 'healthy' | 'cooldown' | 'unconfigured';
  cooldownTtlSeconds: number;
  recentCalls: number;
  recentFailures: number;
}

export interface AdminProviderUsageDTO {
  provider: AiProviderName;
  configured: boolean;
  calls: number;
  cachedCalls: number;
  failures: number;
  avgDurationMs: number;
  estimatedCostUsd: number;
}

export interface AdminAiUserUsageDTO {
  userId: string;
  userName: string;
  userEmail: string;
  callsThisMonth: number;
  failuresThisMonth: number;
  estimatedCostUsd: number;
  lastUsedAt: string | null;
}

export interface AdminAiUsageDTO {
  month: string;
  totals: {
    totalCalls: number;
    cachedCalls: number;
    failedCalls: number;
    failureRatePercent: number;
    estimatedCostUsd: number;
    healthyGeminiKeys: number;
    totalGeminiKeys: number;
  };
  providers: AdminProviderUsageDTO[];
  geminiKeys: AdminGeminiKeyHealthDTO[];
  perUserUsage: AdminAiUserUsageDTO[];
}

export interface AdminCronJobStatusDTO {
  key: string;
  name: string;
  path: string;
  schedule: string;
  description: string;
  lastStatus: CronRunStatus | 'never';
  lastRunAt: string | null;
  lastDurationMs: number | null;
  lastTrigger: 'cron' | 'manual' | null;
  lastSummary: string | null;
  lastError: string | null;
}

export interface AdminCronRunDTO {
  id: string;
  jobKey: string;
  jobName: string;
  status: CronRunStatus;
  trigger: 'cron' | 'manual';
  durationMs: number;
  summary: string | null;
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface AdminJobsResponseDTO {
  jobs: AdminCronJobStatusDTO[];
  recentRuns: AdminCronRunDTO[];
}

export interface AdminEmailLogDTO {
  id: string;
  to: string;
  subject: string;
  template: string;
  status: EmailLogStatus;
  messageId: string | null;
  errorMessage: string | null;
  retryCount: number;
  lastAttemptAt: string;
  createdAt: string;
}

export interface AdminEmailLogsResponseDTO {
  stats: {
    total: number;
    sent: number;
    failed: number;
    retried: number;
  };
  items: AdminEmailLogDTO[];
}

export interface AdminInboxItemDTO {
  id: string;
  kind: InboxItemKind;
  senderName: string;
  senderEmail: string;
  subject: string;
  message: string;
  subType: string | null;
  currentPage: string | null;
  appVersion: string | null;
  hasScreenshot: boolean;
  status: string;
  repliedAt: string | null;
  createdAt: string;
}

export interface AdminInboxResponseDTO {
  stats: {
    total: number;
    openCount: number;
    contactCount: number;
    feedbackCount: number;
    resolvedCount: number;
  };
  items: AdminInboxItemDTO[];
}

export interface FeatureFlagsDTO {
  showPricingPage: boolean;
  signupsOpen: boolean;
  aiEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  updatedBy: string | null;
  updatedAt: string;
}

export interface ServiceHealthCheckDTO {
  service: 'mongodb' | 'redis' | 'smtp' | 'gemini' | 'grok' | 'nvidia';
  label: string;
  status: 'healthy' | 'degraded' | 'down' | 'unconfigured';
  latencyMs: number | null;
  detail: string;
  checkedAt: string;
}

export interface AdminSystemHealthDTO {
  overall: 'healthy' | 'degraded' | 'down';
  checkedAt: string;
  nodeVersion: string;
  uptimeSeconds: number;
  checks: ServiceHealthCheckDTO[];
}

export interface AnnouncementDTO {
  id: string;
  title: string;
  message: string;
  severity: AnnouncementSeverity;
  ctaLabel: string | null;
  ctaUrl: string | null;
  active: boolean;
  dismissible: boolean;
  startsAt: string | null;
  endsAt: string | null;
  isLiveNow: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ActiveAnnouncementsResponseDTO {
  announcements: AnnouncementDTO[];
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

export const userRoleSchema = z.enum(USER_ROLES);
