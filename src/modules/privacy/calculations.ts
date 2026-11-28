import { ACCOUNT_DELETION_GRACE_DAYS, DATA_RETENTION_DAYS } from '@/constants/privacy';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Computes the UTC purge timestamp N days after deletion request (default 7-day grace period).
 */
export function computeDeletionGraceDate(
  requestedAt: Date = new Date(),
  graceDays: number = ACCOUNT_DELETION_GRACE_DAYS,
): Date {
  return new Date(requestedAt.getTime() + graceDays * MS_PER_DAY);
}

/**
 * Returns remaining whole grace days (0 once the grace period has elapsed).
 */
export function computeGraceDaysRemaining(
  scheduledPurgeAt: Date,
  now: Date = new Date(),
): number {
  const diffMs = scheduledPurgeAt.getTime() - now.getTime();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / MS_PER_DAY);
}

/**
 * Computes deterministic UTC retention cutoffs for the daily data-retention purge cron.
 */
export function computeRetentionCutoffs(now: Date = new Date()): {
  expiredAuthTokenBefore: Date;
  auditLogBefore: Date;
  readNotificationBefore: Date;
} {
  return {
    expiredAuthTokenBefore: new Date(
      now.getTime() - DATA_RETENTION_DAYS.EXPIRED_AUTH_TOKENS * MS_PER_DAY,
    ),
    auditLogBefore: new Date(now.getTime() - DATA_RETENTION_DAYS.AUDIT_LOGS * MS_PER_DAY),
    readNotificationBefore: new Date(
      now.getTime() - DATA_RETENTION_DAYS.READ_NOTIFICATIONS * MS_PER_DAY,
    ),
  };
}

/**
 * Detects whether a successful login came from an unseen IP + device combination
 * compared against recent successful login history.
 */
export function isSuspiciousLoginFingerprint(
  current: { ipAddress: string; deviceLabel: string },
  priorSuccessfulLogins: readonly { ipAddress: string; deviceLabel: string }[],
): boolean {
  if (priorSuccessfulLogins.length === 0) {
    // First recorded login for a brand-new account is expected, not suspicious
    return false;
  }

  const normalizedIp = current.ipAddress.trim().toLowerCase();
  const normalizedDevice = current.deviceLabel.trim().toLowerCase();

  const knownIp = priorSuccessfulLogins.some(
    (entry) => entry.ipAddress.trim().toLowerCase() === normalizedIp,
  );
  const knownDevice = priorSuccessfulLogins.some(
    (entry) => entry.deviceLabel.trim().toLowerCase() === normalizedDevice,
  );

  // Flag when both IP and device fingerprint are completely unseen
  return !knownIp && !knownDevice;
}

/**
 * Neutralizes spreadsheet formula prefixes (=, +, -, @) before writing user strings into Excel/CSV.
 */
export function neutralizeFormulaCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    return `'${text}`;
  }
  return text;
}
