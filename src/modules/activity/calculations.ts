import { AUDIT_LIMITS, AUDIT_REDACTED_FIELDS } from '@/constants/activity';
import type { AuditFieldChangeDTO } from './schema';

const IGNORED_DIFF_KEYS = new Set([
  '_id',
  'id',
  'userId',
  'createdAt',
  'updatedAt',
  '__v',
  'normalizedName',
  'normalizedMerchant',
]);

/**
 * Converts camelCase or snake_case field keys into readable UI labels.
 */
export function humanizeFieldName(field: string): string {
  return field
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .trim();
}

function truncateString(value: string): string {
  if (value.length <= AUDIT_LIMITS.MAX_STRING_VALUE_LENGTH) return value;
  return `${value.slice(0, AUDIT_LIMITS.MAX_STRING_VALUE_LENGTH - 1)}…`;
}

function normalizeValue(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return truncateString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (depth >= 3) return '[nested]';

  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => normalizeValue(item, depth + 1));
  }

  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (typeof obj.toHexString === 'function') {
      return String(obj);
    }
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (AUDIT_REDACTED_FIELDS.has(k)) continue;
      if (k.startsWith('$') || k.startsWith('_') && k !== '_id') continue;
      clean[k] = normalizeValue(v, depth + 1);
    }
    return clean;
  }

  return String(value);
}

/**
 * Strips secrets, Mongoose internals, and oversized strings from a snapshot
 * before persisting it inside an audit log entry.
 */
export function sanitizeAuditSnapshot(
  input: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!input || typeof input !== 'object') return null;
  const plain =
    typeof (input as { toObject?: () => Record<string, unknown> }).toObject === 'function'
      ? (input as { toObject: () => Record<string, unknown> }).toObject()
      : input;

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(plain)) {
    if (AUDIT_REDACTED_FIELDS.has(key)) continue;
    if (key === '_id') {
      result.id = String(value);
      continue;
    }
    result[key] = normalizeValue(value, 0);
  }
  return result;
}

/**
 * Formats an audit snapshot value for human-readable field diff display.
 */
export function formatAuditValue(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value.length === 0 ? null : truncateString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    const joined = value
      .map((item) => (typeof item === 'object' && item !== null ? JSON.stringify(item) : String(item)))
      .join(', ');
    return truncateString(joined);
  }
  if (typeof value === 'object') {
    return truncateString(JSON.stringify(value));
  }
  return String(value);
}

/**
 * Computes deterministic field-level changes between `before` and `after` snapshots.
 * Excludes internal timestamps and redacted secret fields.
 */
export function computeFieldDiffs(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): AuditFieldChangeDTO[] {
  const keys = new Set<string>([
    ...Object.keys(before ?? {}),
    ...Object.keys(after ?? {}),
  ]);

  const sortedKeys = Array.from(keys)
    .filter((key) => !IGNORED_DIFF_KEYS.has(key) && !AUDIT_REDACTED_FIELDS.has(key))
    .sort((a, b) => a.localeCompare(b));

  const diffs: AuditFieldChangeDTO[] = [];

  for (const key of sortedKeys) {
    if (diffs.length >= AUDIT_LIMITS.MAX_DIFF_FIELDS) break;
    const prevRaw = before ? before[key] : undefined;
    const nextRaw = after ? after[key] : undefined;
    const prevFormatted = formatAuditValue(prevRaw);
    const nextFormatted = formatAuditValue(nextRaw);

    if (prevFormatted === nextFormatted) continue;

    diffs.push({
      field: key,
      label: humanizeFieldName(key),
      before: prevFormatted,
      after: nextFormatted,
    });
  }

  return diffs;
}

/**
 * Produces a concise human-readable summary of a browser User-Agent string.
 */
export function summarizeUserAgent(ua: string): string {
  if (!ua || ua === 'unknown') return 'System / Unknown device';
  const browser = ua.includes('Edg/')
    ? 'Edge'
    : ua.includes('Chrome/')
      ? 'Chrome'
      : ua.includes('Firefox/')
        ? 'Firefox'
        : ua.includes('Safari/')
          ? 'Safari'
          : 'Browser';
  const os = ua.includes('Mac OS')
    ? 'macOS'
    : ua.includes('Windows')
      ? 'Windows'
      : ua.includes('Android')
        ? 'Android'
        : ua.includes('iPhone') || ua.includes('iPad')
          ? 'iOS'
          : ua.includes('Linux')
            ? 'Linux'
            : '';

  return os ? `${browser} on ${os}` : browser;
}
