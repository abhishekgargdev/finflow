import {
  ADMIN_LIMITS,
  AI_ESTIMATED_COST_USD_PER_CALL,
} from '@/constants/admin';
import type { AiProviderName } from '@/constants/advisor';
import type { AdminDailySignupPointDTO } from './schema';

/**
 * Produces a contiguous N-day UTC signup time-series filling zero-count days.
 */
export function buildDailySignupSeries(
  countsByDate: ReadonlyMap<string, number>,
  days: number = ADMIN_LIMITS.DAILY_SIGNUP_WINDOW_DAYS,
  now: Date = new Date(),
): AdminDailySignupPointDTO[] {
  const series: AdminDailySignupPointDTO[] = [];
  const baseUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const dayDate = new Date(baseUtc - offset * 86_400_000);
    const isoDay = dayDate.toISOString().slice(0, 10);
    const label = dayDate.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });

    series.push({
      date: isoDay,
      label,
      count: countsByDate.get(isoDay) ?? 0,
    });
  }

  return series;
}

/**
 * Estimates USD cost for an AI call; cached and failed calls incur zero billable estimate.
 */
export function estimateAiCallCostUsd(
  provider: AiProviderName,
  status: 'success' | 'failed' | 'cached',
): number {
  if (status !== 'success') return 0;
  return AI_ESTIMATED_COST_USD_PER_CALL[provider] ?? 0;
}

/**
 * Formats byte counts cleanly for Admin Overview and User storage readouts.
 */
export function formatBytesHuman(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'] as const;
  let value = bytes;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  const decimals = idx === 0 ? 0 : value >= 100 ? 0 : 1;
  return `${value.toFixed(decimals)} ${units[idx]}`;
}

/**
 * Evaluates whether a system announcement is currently live for users given active flag and optional schedule window.
 */
export function isAnnouncementCurrentlyActive(
  announcement: {
    active: boolean;
    startsAt: Date | string | null;
    endsAt: Date | string | null;
    deletedAt?: Date | string | null;
  },
  now: Date = new Date(),
): boolean {
  if (!announcement.active || announcement.deletedAt) return false;
  const nowMs = now.getTime();
  if (announcement.startsAt) {
    const startMs = new Date(announcement.startsAt).getTime();
    if (Number.isFinite(startMs) && startMs > nowMs) return false;
  }
  if (announcement.endsAt) {
    const endMs = new Date(announcement.endsAt).getTime();
    if (Number.isFinite(endMs) && endMs < nowMs) return false;
  }
  return true;
}

/**
 * Rejects unsafe javascript:/data: protocols in announcement CTA links.
 */
export function sanitizeAnnouncementUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Computes overall system health state from individual service checks.
 */
export function computeOverallHealth(
  statuses: ReadonlyArray<'healthy' | 'degraded' | 'down' | 'unconfigured'>,
): 'healthy' | 'degraded' | 'down' {
  if (statuses.includes('down')) return 'down';
  if (statuses.includes('degraded')) return 'degraded';
  return 'healthy';
}
