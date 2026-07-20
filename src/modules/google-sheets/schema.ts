import { z } from 'zod';
import {
  GOOGLE_AUTH_MODES,
  GOOGLE_CONNECTION_STATUSES,
  GOOGLE_SHEETS_SYNC_MODULES,
  GOOGLE_SYNC_TRIGGERS,
} from '@/constants/google-sheets';

export const googleSheetModuleSchema = z.enum(GOOGLE_SHEETS_SYNC_MODULES);

export const syncGoogleSheetsSchema = z.object({
  modules: z
    .array(googleSheetModuleSchema)
    .min(1, 'Select at least one module to sync')
    .max(GOOGLE_SHEETS_SYNC_MODULES.length)
    .optional(),
});

export type SyncGoogleSheetsInput = z.infer<typeof syncGoogleSheetsSchema>;

export const updateGoogleSettingsSchema = z
  .object({
    selectedModules: z
      .array(googleSheetModuleSchema)
      .min(1, 'Select at least one module to sync')
      .max(GOOGLE_SHEETS_SYNC_MODULES.length)
      .optional(),
    autoDailySync: z.boolean().optional(),
  })
  .refine(
    (val) => val.selectedModules !== undefined || val.autoDailySync !== undefined,
    'At least one preference field is required',
  );

export type UpdateGoogleSettingsInput = z.infer<typeof updateGoogleSettingsSchema>;

export const registerWorkspaceConnectionSchema = z.object({
  email: z.string().trim().email('Valid Google email is required').max(254),
});

export type RegisterWorkspaceConnectionInput = z.infer<
  typeof registerWorkspaceConnectionSchema
>;

export const googleConnectQuerySchema = z.object({
  redirect: z.enum(['0', '1']).optional(),
});

export type GoogleConnectQueryInput = z.infer<typeof googleConnectQuerySchema>;

export const googleCallbackQuerySchema = z.object({
  code: z.string().trim().max(2048).optional(),
  state: z.string().trim().max(256).optional(),
  error: z.string().trim().max(256).optional(),
  error_description: z.string().trim().max(512).optional(),
});

export type GoogleCallbackQueryInput = z.infer<typeof googleCallbackQuerySchema>;

export const googleSyncSummarySchema = z.object({
  rowsWritten: z.number().int().min(0),
  tabsSynced: z.array(z.string()),
  durationMs: z.number().int().min(0),
  triggeredBy: z.enum(GOOGLE_SYNC_TRIGGERS),
});

export type GoogleSyncSummaryDTO = z.infer<typeof googleSyncSummarySchema>;

export const googleConnectionStatusDtoSchema = z.object({
  connected: z.boolean(),
  status: z.enum(GOOGLE_CONNECTION_STATUSES),
  authMode: z.enum(GOOGLE_AUTH_MODES).nullable(),
  hasOfflineRefreshToken: z.boolean(),
  email: z.string().nullable(),
  spreadsheetId: z.string().nullable(),
  spreadsheetUrl: z.string().nullable(),
  spreadsheetTitle: z.string(),
  selectedModules: z.array(googleSheetModuleSchema),
  autoDailySync: z.boolean(),
  lastSyncedAt: z.string().nullable(),
  lastSyncSummary: googleSyncSummarySchema.nullable(),
  lastError: z.string().nullable(),
  oauthServerConfigured: z.boolean(),
  workspacePopupAvailable: z.boolean(),
  redirectUri: z.string(),
  scopes: z.array(z.string()),
});

export type GoogleConnectionStatusDTO = z.infer<typeof googleConnectionStatusDtoSchema>;

export const googleSyncResultDtoSchema = z.object({
  spreadsheetId: z.string(),
  spreadsheetUrl: z.string(),
  createdNewSpreadsheet: z.boolean(),
  tabsSynced: z.array(z.string()),
  rowsWritten: z.number().int().min(0),
  chunksWritten: z.number().int().min(0),
  durationMs: z.number().int().min(0),
  syncedAt: z.string(),
});

export type GoogleSyncResultDTO = z.infer<typeof googleSyncResultDtoSchema>;

export const googleConnectResultDtoSchema = z.object({
  authorizeUrl: z.string().url(),
  redirectUri: z.string(),
  scopes: z.array(z.string()),
});

export type GoogleConnectResultDTO = z.infer<typeof googleConnectResultDtoSchema>;
