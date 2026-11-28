export const POLICY_VERSIONS = {
  TERMS: '2026-12-15',
  PRIVACY: '2026-12-15',
  COOKIES: '2026-12-15',
} as const;

export const CONSENT_DOCUMENT_TYPES = ['terms', 'privacy', 'cookies'] as const;
export type ConsentDocumentType = (typeof CONSENT_DOCUMENT_TYPES)[number];

export const ACCOUNT_DELETION_GRACE_DAYS = 7;

export const DATA_RETENTION_DAYS = {
  AUDIT_LOGS: 365,
  READ_NOTIFICATIONS: 90,
  EXPIRED_AUTH_TOKENS: 1,
} as const;

export const DATA_EXPORT_LIMITS = {
  MAX_RECORDS_PER_COLLECTION: 25_000,
  MAX_BACKUP_BYTES: 10 * 1024 * 1024, // 10 MB
  BACKUP_SCHEMA_VERSION: 1,
} as const;
