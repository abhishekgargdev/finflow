import mongoose, { Schema, type Model } from 'mongoose';
import { SUPPORTED_CURRENCY_CODES, type CurrencyCode } from '@/constants/currencies';
import {
  WEEK_START_DAYS,
  WORKSPACE_DEFAULTS,
  WORKSPACE_MEMBER_STATUSES,
  WORKSPACE_ROLES,
  type WeekStartDay,
  type WorkspaceMemberStatus,
  type WorkspaceRole,
} from '@/constants/tenancy';
import { workspaceAuditPlugin } from '@/lib/mongoose-plugins';

export interface WorkspaceDocument {
  _id: mongoose.Types.ObjectId;
  name: string;
  ownerId: string;
  userId: string;
  baseCurrency: CurrencyCode;
  timezone: string;
  monthStartDay: number;
  weekStartsOn: WeekStartDay;
  financialYearStartMonth: number;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: Date | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkspaceMemberDocument {
  _id: mongoose.Types.ObjectId;
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
  status: WorkspaceMemberStatus;
  invitedBy: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: Date | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

const WorkspaceSchema = new Schema<WorkspaceDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    ownerId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    baseCurrency: {
      type: String,
      enum: SUPPORTED_CURRENCY_CODES,
      default: WORKSPACE_DEFAULTS.BASE_CURRENCY,
    },
    timezone: { type: String, default: WORKSPACE_DEFAULTS.TIMEZONE, trim: true },
    monthStartDay: {
      type: Number,
      default: WORKSPACE_DEFAULTS.MONTH_START_DAY,
      min: 1,
      max: 28,
    },
    weekStartsOn: {
      type: String,
      enum: WEEK_START_DAYS,
      default: WORKSPACE_DEFAULTS.WEEK_STARTS_ON,
    },
    financialYearStartMonth: {
      type: Number,
      default: WORKSPACE_DEFAULTS.FINANCIAL_YEAR_START_MONTH,
      min: 1,
      max: 12,
    },
  },
  { timestamps: true },
);

WorkspaceSchema.index({ ownerId: 1, deletedAt: 1 });
WorkspaceSchema.plugin(workspaceAuditPlugin, { requireWorkspaceId: false });

const WorkspaceMemberSchema = new Schema<WorkspaceMemberDocument>(
  {
    workspaceId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    role: { type: String, enum: WORKSPACE_ROLES, required: true, default: 'owner' },
    status: {
      type: String,
      enum: WORKSPACE_MEMBER_STATUSES,
      required: true,
      default: 'active',
    },
    invitedBy: { type: String, default: null },
  },
  { timestamps: true },
);

WorkspaceMemberSchema.index({ workspaceId: 1, userId: 1 }, { unique: true });
WorkspaceMemberSchema.index({ userId: 1, status: 1, deletedAt: 1 });
WorkspaceMemberSchema.plugin(workspaceAuditPlugin, { requireWorkspaceId: false });

export const WorkspaceModel: Model<WorkspaceDocument> =
  (mongoose.models.Workspace as Model<WorkspaceDocument> | undefined) ??
  mongoose.model<WorkspaceDocument>('Workspace', WorkspaceSchema);

export const WorkspaceMemberModel: Model<WorkspaceMemberDocument> =
  (mongoose.models.WorkspaceMember as Model<WorkspaceMemberDocument> | undefined) ??
  mongoose.model<WorkspaceMemberDocument>('WorkspaceMember', WorkspaceMemberSchema);
