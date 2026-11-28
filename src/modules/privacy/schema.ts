import { z } from 'zod';
import {
  CONSENT_DOCUMENT_TYPES,
  DATA_EXPORT_LIMITS,
  type ConsentDocumentType,
} from '@/constants/privacy';

export const recordConsentSchema = z.object({
  documentType: z.enum(CONSENT_DOCUMENT_TYPES),
  version: z.string().trim().min(1).max(40),
  accepted: z.boolean(),
  preferences: z
    .object({
      essential: z.boolean().default(true),
      analytics: z.boolean().default(false),
    })
    .optional(),
});

export type RecordConsentInput = z.infer<typeof recordConsentSchema>;

export const scheduleAccountDeletionSchema = z.object({
  currentPassword: z.string().min(1).max(128).optional(),
  emailConfirmation: z.string().trim().email('Enter your account email to confirm'),
  reason: z.string().trim().max(500).optional(),
  confirmPhrase: z.literal('DELETE', {
    message: 'Type DELETE to schedule account deletion',
  }),
});

export type ScheduleAccountDeletionInput = z.infer<typeof scheduleAccountDeletionSchema>;

export const cancelAccountDeletionSchema = z.object({
  token: z.string().trim().min(8).max(128).optional(),
});

export type CancelAccountDeletionInput = z.infer<typeof cancelAccountDeletionSchema>;

export const backupAccountItemSchema = z.object({
  name: z.string().trim().min(1).max(80),
  type: z.enum(['bank', 'cash', 'credit_card', 'wallet', 'investment', 'other']),
  currency: z.string().trim().min(3).max(3).default('INR'),
  balanceMinor: z.number().int(),
  openingBalanceMinor: z.number().int().optional(),
  institution: z.string().trim().max(120).optional().nullable(),
});

export const backupCategoryItemSchema = z.object({
  name: z.string().trim().min(1).max(60),
  type: z.enum(['expense', 'income']),
  icon: z.string().trim().max(40).optional(),
  color: z.string().trim().max(24).optional(),
});

export const backupExpenseItemSchema = z.object({
  amountMinor: z.number().int().positive(),
  currency: z.string().trim().min(3).max(3).default('INR'),
  date: z.string().datetime({ offset: true }).or(z.string().min(10).max(40)),
  merchant: z.string().trim().min(1).max(120),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const backupIncomeItemSchema = z.object({
  amountMinor: z.number().int().positive(),
  currency: z.string().trim().min(3).max(3).default('INR'),
  date: z.string().datetime({ offset: true }).or(z.string().min(10).max(40)),
  source: z.string().trim().min(1).max(120),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const restoreBackupPayloadSchema = z.object({
  schemaVersion: z.number().int().min(1).max(DATA_EXPORT_LIMITS.BACKUP_SCHEMA_VERSION),
  exportedAt: z.string().trim().min(10).max(40),
  confirmPhrase: z.literal('RESTORE', {
    message: 'Type RESTORE to confirm restoring backup records',
  }),
  collections: z.object({
    accounts: z.array(backupAccountItemSchema).max(100).default([]),
    categories: z.array(backupCategoryItemSchema).max(200).default([]),
    expenses: z.array(backupExpenseItemSchema).max(5000).default([]),
    incomes: z.array(backupIncomeItemSchema).max(5000).default([]),
  }),
});

export type RestoreBackupPayload = z.infer<typeof restoreBackupPayloadSchema>;

export interface ConsentRecordDTO {
  id: string;
  documentType: ConsentDocumentType;
  version: string;
  accepted: boolean;
  preferences: { essential: boolean; analytics: boolean } | null;
  createdAt: string;
}

export interface AccountDeletionStatusDTO {
  pending: boolean;
  scheduledPurgeAt: string | null;
  daysRemaining: number;
  requestedAt: string | null;
  reason: string | null;
}

export interface DataRetentionSummaryDTO {
  expiredAuthTokensDeleted: number;
  oldAuditLogsDeleted: number;
  oldReadNotificationsDeleted: number;
  accountsPurged: number;
  executedAt: string;
}

export interface BackupRestoreResultDTO {
  accountsRestored: number;
  categoriesRestored: number;
  expensesRestored: number;
  incomesRestored: number;
  skippedDuplicates: number;
}
