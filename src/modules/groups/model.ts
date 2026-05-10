import mongoose, { Schema, type Model, type Types } from 'mongoose';
import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import {
  GROUP_ACTIVITY_ACTIONS,
  GROUP_COLORS,
  GROUP_ICONS,
  GROUP_LIMITS,
  GROUP_MEMBER_STATUSES,
  GROUP_SETTLEMENT_METHODS,
  GROUP_SPLIT_TYPES,
  type GroupActivityAction,
  type GroupIconKey,
  type GroupMemberStatus,
  type GroupSettlementMethod,
  type GroupSplitType,
} from '@/constants/groups';

export interface GroupMemberRecord {
  memberId: string;
  userId: string | null;
  email: string | null;
  name: string;
  status: GroupMemberStatus;
  inviteTokenHash: string | null;
  inviteExpiresAt: Date | null;
  joinedAt: Date | null;
}

export interface GroupDocument {
  _id: Types.ObjectId;
  name: string;
  icon: GroupIconKey;
  color: string;
  members: GroupMemberRecord[];
  createdBy: string;
  currency: CurrencyCode;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface GroupPaidByRecord {
  memberId: string;
  amount: number;
}

export interface GroupSplitRecord {
  memberId: string;
  amount: number;
  percentage?: number;
  shares?: number;
}

export interface GroupReceiptRecord {
  name: string;
  url: string;
  mimeType?: string;
  sizeBytes?: number;
}

export interface GroupMirrorRecord {
  userId: string;
  personalExpenseId: string;
  mirroredAt: Date;
}

export interface GroupExpenseDocument {
  _id: Types.ObjectId;
  groupId: string;
  title: string;
  /** Strictly integer minor units. */
  amount: number;
  currency: CurrencyCode;
  paidBy: GroupPaidByRecord[];
  splitType: GroupSplitType;
  splits: GroupSplitRecord[];
  category: string;
  date: Date;
  notes: string;
  receipt: GroupReceiptRecord | null;
  mirroredBy: GroupMirrorRecord[];
  createdBy: string;
  updatedBy: string;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface GroupSettlementDocument {
  _id: Types.ObjectId;
  groupId: string;
  /** Debtor memberId paying the settlement. */
  from: string;
  /** Creditor memberId receiving the settlement. */
  to: string;
  /** Strictly integer minor units. */
  amount: number;
  currency: CurrencyCode;
  date: Date;
  method: GroupSettlementMethod;
  notes: string;
  isPartial: boolean;
  recordedBy: string;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface GroupActivityDiffRecord {
  field: string;
  before: string;
  after: string;
}

export interface GroupActivityDocument {
  _id: Types.ObjectId;
  groupId: string;
  action: GroupActivityAction;
  actorUserId: string;
  actorName: string;
  summary: string;
  entityId: string | null;
  changes: GroupActivityDiffRecord[];
  createdAt: Date;
  updatedAt: Date;
}

const groupMemberSchema = new Schema<GroupMemberRecord>(
  {
    memberId: { type: String, required: true, trim: true },
    userId: { type: String, default: null },
    email: { type: String, default: null, lowercase: true, trim: true },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: GROUP_LIMITS.MAX_MEMBER_NAME_LENGTH,
    },
    status: {
      type: String,
      enum: GROUP_MEMBER_STATUSES,
      default: 'guest',
    },
    inviteTokenHash: { type: String, default: null },
    inviteExpiresAt: { type: Date, default: null },
    joinedAt: { type: Date, default: null },
  },
  { _id: false },
);

const groupSchema = new Schema<GroupDocument>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: GROUP_LIMITS.MAX_GROUP_NAME_LENGTH,
    },
    icon: {
      type: String,
      enum: GROUP_ICONS,
      default: 'users',
    },
    color: {
      type: String,
      default: GROUP_COLORS[0],
      trim: true,
    },
    members: {
      type: [groupMemberSchema],
      default: [],
    },
    createdBy: { type: String, required: true, index: true },
    currency: {
      type: String,
      enum: SUPPORTED_CURRENCY_CODES,
      default: DEFAULT_CURRENCY,
    },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'groups',
  },
);

groupSchema.index({ createdBy: 1, deletedAt: 1, updatedAt: -1 });
groupSchema.index({ 'members.userId': 1, deletedAt: 1, updatedAt: -1 });
groupSchema.index({ 'members.email': 1, deletedAt: 1 });
groupSchema.index({ 'members.inviteTokenHash': 1, deletedAt: 1 });

const paidBySchema = new Schema<GroupPaidByRecord>(
  {
    memberId: { type: String, required: true, trim: true },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Payer amount must be integer minor units',
      },
    },
  },
  { _id: false },
);

const splitSchema = new Schema<GroupSplitRecord>(
  {
    memberId: { type: String, required: true, trim: true },
    amount: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Split amount must be integer minor units',
      },
    },
    percentage: { type: Number, min: 0, max: 100 },
    shares: { type: Number, min: 0, max: 10_000 },
  },
  { _id: false },
);

const receiptSchema = new Schema<GroupReceiptRecord>(
  {
    name: { type: String, required: true, trim: true, maxlength: 140 },
    url: { type: String, required: true, trim: true, maxlength: 750_000 },
    mimeType: { type: String, trim: true, maxlength: 100 },
    sizeBytes: { type: Number, min: 0, max: 500 * 1024 },
  },
  { _id: false },
);

const mirrorSchema = new Schema<GroupMirrorRecord>(
  {
    userId: { type: String, required: true },
    personalExpenseId: { type: String, required: true },
    mirroredAt: { type: Date, default: () => new Date() },
  },
  { _id: false },
);

const groupExpenseSchema = new Schema<GroupExpenseDocument>(
  {
    groupId: { type: String, required: true, index: true },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: GROUP_LIMITS.MAX_EXPENSE_TITLE_LENGTH,
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Group expense amount must be integer minor units',
      },
    },
    currency: {
      type: String,
      enum: SUPPORTED_CURRENCY_CODES,
      default: DEFAULT_CURRENCY,
    },
    paidBy: { type: [paidBySchema], required: true },
    splitType: {
      type: String,
      enum: GROUP_SPLIT_TYPES,
      default: 'equal',
    },
    splits: { type: [splitSchema], required: true },
    category: {
      type: String,
      trim: true,
      maxlength: GROUP_LIMITS.MAX_CATEGORY_LENGTH,
      default: 'Other',
    },
    date: { type: Date, required: true },
    notes: {
      type: String,
      trim: true,
      maxlength: GROUP_LIMITS.MAX_NOTES_LENGTH,
      default: '',
    },
    receipt: { type: receiptSchema, default: null },
    mirroredBy: { type: [mirrorSchema], default: [] },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'group_expenses',
  },
);

groupExpenseSchema.index({ groupId: 1, deletedAt: 1, date: -1 });
groupExpenseSchema.index({ groupId: 1, category: 1, deletedAt: 1 });

const groupSettlementSchema = new Schema<GroupSettlementDocument>(
  {
    groupId: { type: String, required: true, index: true },
    from: { type: String, required: true, trim: true },
    to: { type: String, required: true, trim: true },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Settlement amount must be integer minor units',
      },
    },
    currency: {
      type: String,
      enum: SUPPORTED_CURRENCY_CODES,
      default: DEFAULT_CURRENCY,
    },
    date: { type: Date, required: true },
    method: {
      type: String,
      enum: GROUP_SETTLEMENT_METHODS,
      default: 'upi',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: GROUP_LIMITS.MAX_NOTES_LENGTH,
      default: '',
    },
    isPartial: { type: Boolean, default: false },
    recordedBy: { type: String, required: true },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'group_settlements',
  },
);

groupSettlementSchema.index({ groupId: 1, deletedAt: 1, date: -1 });

const activityDiffSchema = new Schema<GroupActivityDiffRecord>(
  {
    field: { type: String, required: true, trim: true, maxlength: 60 },
    before: { type: String, required: true, maxlength: 300 },
    after: { type: String, required: true, maxlength: 300 },
  },
  { _id: false },
);

const groupActivitySchema = new Schema<GroupActivityDocument>(
  {
    groupId: { type: String, required: true, index: true },
    action: {
      type: String,
      enum: GROUP_ACTIVITY_ACTIONS,
      required: true,
    },
    actorUserId: { type: String, required: true },
    actorName: { type: String, required: true, trim: true, maxlength: 100 },
    summary: { type: String, required: true, trim: true, maxlength: 300 },
    entityId: { type: String, default: null },
    changes: { type: [activityDiffSchema], default: [] },
  },
  {
    timestamps: true,
    collection: 'group_activities',
  },
);

groupActivitySchema.index({ groupId: 1, createdAt: -1 });

export const GroupModel: Model<GroupDocument> =
  (mongoose.models.Group as Model<GroupDocument> | undefined) ??
  mongoose.model<GroupDocument>('Group', groupSchema);

export const GroupExpenseModel: Model<GroupExpenseDocument> =
  (mongoose.models.GroupExpense as Model<GroupExpenseDocument> | undefined) ??
  mongoose.model<GroupExpenseDocument>('GroupExpense', groupExpenseSchema);

export const GroupSettlementModel: Model<GroupSettlementDocument> =
  (mongoose.models.GroupSettlement as Model<GroupSettlementDocument> | undefined) ??
  mongoose.model<GroupSettlementDocument>('GroupSettlement', groupSettlementSchema);

export const GroupActivityModel: Model<GroupActivityDocument> =
  (mongoose.models.GroupActivity as Model<GroupActivityDocument> | undefined) ??
  mongoose.model<GroupActivityDocument>('GroupActivity', groupActivitySchema);
