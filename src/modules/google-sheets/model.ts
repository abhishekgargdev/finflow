import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  GOOGLE_AUTH_MODES,
  GOOGLE_CONNECTION_STATUSES,
  GOOGLE_SHEETS_SYNC_MODULES,
  GOOGLE_SYNC_TRIGGERS,
  type GoogleAuthMode,
  type GoogleConnectionStatus,
  type GoogleSheetsSyncModule,
  type GoogleSyncTrigger,
} from '@/constants/google-sheets';

export interface GoogleSyncSummaryEmbedded {
  rowsWritten: number;
  tabsSynced: string[];
  durationMs: number;
  triggeredBy: GoogleSyncTrigger;
}

export interface GoogleConnectionDocument extends Document {
  userId: string;
  email: string | null;
  encryptedRefreshToken: string | null;
  authMode: GoogleAuthMode;
  spreadsheetId: string | null;
  spreadsheetUrl: string | null;
  selectedModules: GoogleSheetsSyncModule[];
  autoDailySync: boolean;
  /** Desired number of Google Sheets syncs per calendar month (for monthly reminder tracking). */
  monthlySyncTarget: number;
  /** Completed sync count within `monthlySyncMonthKey` (YYYY-MM). */
  monthlySyncCount: number;
  monthlySyncMonthKey: string | null;
  lastSyncedAt: Date | null;
  lastSyncSummary: GoogleSyncSummaryEmbedded | null;
  lastError: string | null;
  status: GoogleConnectionStatus;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const syncSummarySchema = new Schema<GoogleSyncSummaryEmbedded>(
  {
    rowsWritten: { type: Number, required: true, min: 0 },
    tabsSynced: { type: [String], default: [] },
    durationMs: { type: Number, required: true, min: 0 },
    triggeredBy: { type: String, enum: GOOGLE_SYNC_TRIGGERS, required: true },
  },
  { _id: false },
);

const googleConnectionSchema = new Schema<GoogleConnectionDocument>(
  {
    userId: { type: String, required: true },
    email: { type: String, default: null, trim: true, maxlength: 254 },
    encryptedRefreshToken: { type: String, default: null },
    authMode: {
      type: String,
      enum: GOOGLE_AUTH_MODES,
      default: 'oauth_offline',
    },
    spreadsheetId: { type: String, default: null, trim: true, maxlength: 256 },
    spreadsheetUrl: { type: String, default: null, trim: true, maxlength: 512 },
    selectedModules: {
      type: [String],
      enum: GOOGLE_SHEETS_SYNC_MODULES,
      default: () => [...GOOGLE_SHEETS_SYNC_MODULES],
    },
    autoDailySync: { type: Boolean, default: false },
    monthlySyncTarget: { type: Number, default: 1, min: 1, max: 31 },
    monthlySyncCount: { type: Number, default: 0, min: 0 },
    monthlySyncMonthKey: { type: String, default: null, maxlength: 7 },
    lastSyncedAt: { type: Date, default: null },
    lastSyncSummary: { type: syncSummarySchema, default: null },
    lastError: { type: String, default: null, maxlength: 500 },
    status: {
      type: String,
      enum: GOOGLE_CONNECTION_STATUSES,
      default: 'disconnected',
      index: true,
    },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'google_connections',
  },
);

googleConnectionSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } },
);
googleConnectionSchema.index({ status: 1, autoDailySync: 1, deletedAt: 1 });

export const GoogleConnectionModel: Model<GoogleConnectionDocument> =
  (mongoose.models.GoogleConnection as Model<GoogleConnectionDocument> | undefined) ??
  mongoose.model<GoogleConnectionDocument>('GoogleConnection', googleConnectionSchema);
