import {
  NOTIFICATION_TYPE_META,
  type EmailDigestMode,
  type NotificationSeverity,
  type NotificationType,
} from '@/constants/notifications';
import type { NotificationTypeKey } from '@/constants/settings';
import { isWithinQuietHours } from '@/modules/settings/quiet-hours';

export interface NotificationChannelPrefs {
  inApp: boolean;
  email: boolean;
  push: boolean;
}

export interface ChannelResolutionInput {
  type: NotificationType;
  severity: NotificationSeverity;
  channelMap: Partial<Record<NotificationTypeKey, NotificationChannelPrefs>>;
  quietHours: { enabled: boolean; start: string; end: string };
  emailDigestMode: EmailDigestMode;
  timezone: string;
  nowUtc?: Date;
  forceChannels?: {
    inApp?: boolean;
    email?: boolean;
    push?: boolean;
  };
}

export interface ChannelResolutionOutput {
  inApp: boolean;
  emailAction: 'send' | 'batch' | 'skip';
  pushAction: 'send' | 'skip';
  quietHoursActive: boolean;
}

/**
 * Validates and sanitizes an in-app notification link so only safe same-origin
 * relative paths are stored (blocks open redirects like `//evil.com` or `javascript:`).
 */
export function sanitizeNotificationLink(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return null;
  }
  if (/[\r\n\0]/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

/**
 * Resolves per-channel fan-out decisions from user preferences, quiet hours,
 * severity, and daily email digest settings.
 */
export function resolveChannelDecision(input: ChannelResolutionInput): ChannelResolutionOutput {
  const meta = NOTIFICATION_TYPE_META[input.type];
  const now = input.nowUtc ?? new Date();
  const quietHoursActive = isWithinQuietHours(input.quietHours, now, input.timezone);
  const bypassQuietHours =
    input.severity === 'critical' &&
    (meta.bypassQuietHoursWhenCritical || input.type === 'security');

  const pref: NotificationChannelPrefs = meta.preferenceKey
    ? (input.channelMap[meta.preferenceKey] ?? { inApp: true, email: true, push: false })
    : getDefaultChannelsForUnmappedType(input.type, input.severity);

  const wantInApp = input.forceChannels?.inApp ?? pref.inApp;
  const wantEmail = input.forceChannels?.email ?? pref.email;
  const wantPush = input.forceChannels?.push ?? pref.push;

  let emailAction: 'send' | 'batch' | 'skip' = 'skip';
  if (wantEmail) {
    if (bypassQuietHours || input.forceChannels?.email === true) {
      emailAction = 'send';
    } else if (input.emailDigestMode === 'daily_digest' || quietHoursActive) {
      // Batch into the daily digest instead of dropping email alerts during quiet hours
      emailAction = 'batch';
    } else {
      emailAction = 'send';
    }
  }

  let pushAction: 'send' | 'skip' = 'skip';
  if (wantPush) {
    if (bypassQuietHours || input.forceChannels?.push === true || !quietHoursActive) {
      pushAction = 'send';
    }
  }

  return {
    inApp: wantInApp,
    emailAction,
    pushAction,
    quietHoursActive,
  };
}

function getDefaultChannelsForUnmappedType(
  type: NotificationType,
  severity: NotificationSeverity,
): NotificationChannelPrefs {
  switch (type) {
    case 'security':
      return { inApp: true, email: true, push: severity === 'critical' || severity === 'warning' };
    case 'group_invite':
    case 'group_settlement':
      return { inApp: true, email: true, push: true };
    case 'import_done':
      return { inApp: true, email: false, push: false };
    case 'system':
    default:
      return { inApp: true, email: false, push: false };
  }
}

export interface DigestNotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  severity: NotificationSeverity;
  link: string | null;
  createdAt: Date;
}

export interface GroupedDigestSection {
  type: NotificationType;
  label: string;
  count: number;
  items: DigestNotificationItem[];
}

/**
 * Groups pending digest notifications by type, prioritizing critical/warning items first.
 */
export function groupNotificationsForDigest(
  items: readonly DigestNotificationItem[],
): GroupedDigestSection[] {
  const severityWeight: Record<NotificationSeverity, number> = {
    critical: 0,
    warning: 1,
    success: 2,
    info: 3,
  };

  const map = new Map<NotificationType, DigestNotificationItem[]>();
  for (const item of items) {
    const bucket = map.get(item.type) ?? [];
    bucket.push(item);
    map.set(item.type, bucket);
  }

  const sections: GroupedDigestSection[] = [];
  for (const [type, list] of map.entries()) {
    const sorted = [...list].sort((a, b) => {
      const sevDiff = severityWeight[a.severity] - severityWeight[b.severity];
      if (sevDiff !== 0) return sevDiff;
      return b.createdAt.getTime() - a.createdAt.getTime();
    });

    sections.push({
      type,
      label: NOTIFICATION_TYPE_META[type].label,
      count: sorted.length,
      items: sorted,
    });
  }

  return sections.sort((a, b) => b.count - a.count);
}

/**
 * Formats a concise human-friendly relative timestamp for notifications.
 */
export function formatRelativeNotificationTime(isoDate: string, now: Date = new Date()): string {
  const date = new Date(isoDate);
  const diffMs = Math.max(0, now.getTime() - date.getTime());
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
