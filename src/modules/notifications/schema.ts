import { z } from 'zod';
import {
  NOTIFICATION_LIMITS,
  NOTIFICATION_SEVERITIES,
  NOTIFICATION_TYPES,
  type NotificationDeliveryStatus,
  type NotificationSeverity,
  type NotificationType,
} from '@/constants/notifications';

const metadataValueSchema = z.union([z.string().max(120), z.number(), z.boolean(), z.null()]);

export const notifyPayloadSchema = z.object({
  type: z.enum(NOTIFICATION_TYPES),
  title: z.string().trim().min(1, 'Title is required').max(NOTIFICATION_LIMITS.MAX_TITLE_LENGTH),
  body: z.string().trim().min(1, 'Body is required').max(NOTIFICATION_LIMITS.MAX_BODY_LENGTH),
  link: z.string().trim().max(NOTIFICATION_LIMITS.MAX_LINK_LENGTH).nullable().optional(),
  severity: z.enum(NOTIFICATION_SEVERITIES).default('info'),
  dedupeKey: z.string().trim().min(1).max(NOTIFICATION_LIMITS.MAX_DEDUPE_KEY_LENGTH).optional(),
  metadata: z.record(z.string().max(48), metadataValueSchema).optional(),
  /** Optional channel overrides used for explicit user-triggered tests or security events. */
  forceChannels: z
    .object({
      inApp: z.boolean().optional(),
      email: z.boolean().optional(),
      push: z.boolean().optional(),
    })
    .optional(),
  /** Optional custom pre-built Nodemailer template (used when a module has a domain-rich email layout). */
  emailTemplate: z
    .object({
      subject: z.string().trim().min(1).max(200),
      html: z.string().min(1),
      text: z.string().min(1),
    })
    .optional(),
});

export type NotifyPayload = z.input<typeof notifyPayloadSchema>;
export type ParsedNotifyPayload = z.infer<typeof notifyPayloadSchema>;

export const listNotificationsQuerySchema = z.object({
  tab: z.enum(['all', 'unread']).default('all'),
  type: z.enum(NOTIFICATION_TYPES).optional(),
  severity: z.enum(NOTIFICATION_SEVERITIES).optional(),
  search: z.string().trim().max(100).optional(),
  cursor: z.string().trim().max(64).optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(NOTIFICATION_LIMITS.MAX_PAGE_SIZE)
    .default(NOTIFICATION_LIMITS.DEFAULT_PAGE_SIZE),
});

export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;

export const patchNotificationSchema = z.object({
  read: z.boolean(),
});

export type PatchNotificationInput = z.infer<typeof patchNotificationSchema>;

export const markAllReadSchema = z.object({
  type: z.enum(NOTIFICATION_TYPES).optional(),
});

export type MarkAllReadInput = z.infer<typeof markAllReadSchema>;

export const digestCronQuerySchema = z.object({
  mode: z.enum(['daily', 'weekly', 'auto']).default('auto'),
});

export type DigestCronQuery = z.infer<typeof digestCronQuerySchema>;

export {
  pushSubscribeSchema,
  pushUnsubscribeSchema,
  type PushSubscribeInput,
  type PushSubscriptionDTO,
  type PushUnsubscribeInput,
} from '@/modules/settings/schema';

export interface NotificationDTO {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string | null;
  severity: NotificationSeverity;
  readAt: string | null;
  createdAt: string;
  dedupeKey: string | null;
  channels: {
    inApp: boolean;
    email: NotificationDeliveryStatus;
    push: Exclude<NotificationDeliveryStatus, 'batched'>;
  };
  metadata: Record<string, string | number | boolean | null>;
}

export interface NotificationListResponse {
  items: NotificationDTO[];
  unreadCount: number;
  total: number;
  nextCursor: string | null;
  hasMore: boolean;
}

export interface NotifyResultDTO {
  created: boolean;
  deduplicated: boolean;
  notification: NotificationDTO | null;
  delivery: {
    inApp: boolean;
    email: NotificationDeliveryStatus;
    push: Exclude<NotificationDeliveryStatus, 'batched'>;
    pushSentCount: number;
    pushPrunedCount: number;
  };
}

export interface DigestCronSummaryDTO {
  mode: 'daily' | 'weekly' | 'both';
  dailyUsersEmailed: number;
  dailyItemsDigested: number;
  weeklyUsersEmailed: number;
  skippedNoSmtp: boolean;
}
