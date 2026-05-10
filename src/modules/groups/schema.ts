import { z } from 'zod';
import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import { PAYMENT_METHODS, type PaymentMethod } from '@/constants/expenses';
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

const isoDateStringSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid ISO date string');

const safeReceiptUrlSchema = z
  .string()
  .trim()
  .max(750_000, 'Receipt payload is too large')
  .refine(
    (val) =>
      /^https:\/\//i.test(val) ||
      /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(val),
    'Receipt must be an HTTPS URL or a validated JPEG/PNG/WebP image',
  );

export const groupReceiptSchema = z.object({
  name: z.string().trim().min(1).max(140),
  url: safeReceiptUrlSchema,
  mimeType: z.string().trim().max(100).optional(),
  sizeBytes: z.number().int().min(0).max(500 * 1024).optional(),
});

export const initialGroupMemberSchema = z.object({
  name: z.string().trim().min(1, 'Member name is required').max(GROUP_LIMITS.MAX_MEMBER_NAME_LENGTH),
  email: z.string().trim().email('Enter a valid email address').toLowerCase().optional().or(z.literal('')),
});

export const createGroupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Group name is required')
    .max(GROUP_LIMITS.MAX_GROUP_NAME_LENGTH, 'Group name is too long'),
  icon: z.enum(GROUP_ICONS).optional().default('users'),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a 6-digit hex code')
    .optional()
    .default(GROUP_COLORS[0]),
  currency: z.enum(SUPPORTED_CURRENCY_CODES).optional().default(DEFAULT_CURRENCY),
  members: z
    .array(initialGroupMemberSchema)
    .max(GROUP_LIMITS.MAX_MEMBERS_PER_GROUP - 1)
    .optional()
    .default([]),
});

export const updateGroupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Group name is required')
    .max(GROUP_LIMITS.MAX_GROUP_NAME_LENGTH)
    .optional(),
  icon: z.enum(GROUP_ICONS).optional(),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a 6-digit hex code')
    .optional(),
  currency: z.enum(SUPPORTED_CURRENCY_CODES).optional(),
});

export const listGroupsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(GROUP_LIMITS.MAX_PAGE_SIZE)
    .optional()
    .default(GROUP_LIMITS.DEFAULT_PAGE_SIZE),
});

export const addGroupMemberSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Member name is required')
    .max(GROUP_LIMITS.MAX_MEMBER_NAME_LENGTH),
  email: z
    .string()
    .trim()
    .email('Enter a valid email address')
    .toLowerCase()
    .optional()
    .or(z.literal('')),
  sendInvite: z.boolean().optional().default(true),
});

export const removeGroupMemberSchema = z.object({
  memberId: z.string().trim().min(1, 'Member ID is required'),
});

export const acceptGroupInviteSchema = z.object({
  token: z.string().trim().min(16, 'Invalid invite token').max(256),
});

export const paidByEntrySchema = z.object({
  memberId: z.string().trim().min(1, 'Payer member ID is required'),
  amount: z.number().int('Payer amount must be integer minor units').positive('Payer amount must be positive'),
});

export const splitEntrySchema = z.object({
  memberId: z.string().trim().min(1, 'Participant member ID is required'),
  amount: z.number().int('Split amount must be integer minor units').min(0, 'Split amount cannot be negative'),
  percentage: z.number().min(0).max(100).optional(),
  shares: z.number().min(0).max(10_000).optional(),
});

const baseGroupExpenseFields = {
  title: z
    .string()
    .trim()
    .min(1, 'Expense title is required')
    .max(GROUP_LIMITS.MAX_EXPENSE_TITLE_LENGTH),
  amount: z
    .number()
    .int('Amount must be stored in integer minor units')
    .positive('Amount must be greater than zero'),
  paidBy: z.array(paidByEntrySchema).min(1, 'At least one payer is required'),
  splitType: z.enum(GROUP_SPLIT_TYPES),
  splits: z.array(splitEntrySchema).min(1, 'At least one participant is required'),
  category: z.string().trim().min(1).max(GROUP_LIMITS.MAX_CATEGORY_LENGTH).optional().default('Other'),
  date: isoDateStringSchema,
  notes: z.string().trim().max(GROUP_LIMITS.MAX_NOTES_LENGTH).optional().default(''),
  receipt: groupReceiptSchema.nullable().optional().default(null),
};

function validateExpenseInvariants(
  data: {
    amount: number;
    paidBy: readonly { memberId: string; amount: number }[];
    splitType: GroupSplitType;
    splits: readonly { memberId: string; amount: number; percentage?: number; shares?: number }[];
  },
  ctx: z.RefinementCtx,
): void {
  const payerIds = new Set<string>();
  let paidSum = 0;
  for (const payer of data.paidBy) {
    if (payerIds.has(payer.memberId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Duplicate payer member ID in paidBy',
        path: ['paidBy'],
      });
      break;
    }
    payerIds.add(payer.memberId);
    paidSum += payer.amount;
  }

  if (paidSum !== data.amount) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Paid amounts (${paidSum}) must equal total expense amount (${data.amount})`,
      path: ['paidBy'],
    });
  }

  const splitIds = new Set<string>();
  let splitSum = 0;
  for (const split of data.splits) {
    if (splitIds.has(split.memberId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Duplicate participant member ID in splits',
        path: ['splits'],
      });
      break;
    }
    splitIds.add(split.memberId);
    splitSum += split.amount;
  }

  if (splitSum !== data.amount) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Splits sum (${splitSum}) must equal total expense amount (${data.amount})`,
      path: ['splits'],
    });
  }

  if (data.splitType === 'percentage') {
    const withPct = data.splits.filter((s) => typeof s.percentage === 'number');
    if (withPct.length === data.splits.length) {
      const pctSum = withPct.reduce((sum, item) => sum + (item.percentage ?? 0), 0);
      if (Math.abs(pctSum - 100) > 0.05) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Percentages must sum to 100% (currently ${pctSum.toFixed(2)}%)`,
          path: ['splits'],
        });
      }
    }
  }

  if (data.splitType === 'shares') {
    const withShares = data.splits.filter((s) => typeof s.shares === 'number');
    if (withShares.length === data.splits.length) {
      const shareSum = withShares.reduce((sum, item) => sum + (item.shares ?? 0), 0);
      if (shareSum <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Total shares must be greater than zero',
          path: ['splits'],
        });
      }
    }
  }
}

export const createGroupExpenseSchema = z
  .object(baseGroupExpenseFields)
  .superRefine((data, ctx) => validateExpenseInvariants(data, ctx));

export const updateGroupExpenseSchema = z
  .object(baseGroupExpenseFields)
  .superRefine((data, ctx) => validateExpenseInvariants(data, ctx));

export const listGroupExpensesQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(60).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(GROUP_LIMITS.MAX_PAGE_SIZE)
    .optional()
    .default(GROUP_LIMITS.DEFAULT_PAGE_SIZE),
});

export const mirrorGroupExpenseSchema = z.object({
  accountId: z.string().trim().min(1).optional(),
  categoryId: z.string().trim().min(1).optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional().default('upi'),
});

export const recordSettlementSchema = z
  .object({
    from: z.string().trim().min(1, 'Payer member is required'),
    to: z.string().trim().min(1, 'Recipient member is required'),
    amount: z
      .number()
      .int('Settlement amount must be integer minor units')
      .positive('Settlement amount must be greater than zero'),
    date: isoDateStringSchema.optional(),
    method: z.enum(GROUP_SETTLEMENT_METHODS).optional().default('upi'),
    notes: z.string().trim().max(GROUP_LIMITS.MAX_NOTES_LENGTH).optional().default(''),
  })
  .refine((data) => data.from !== data.to, {
    message: 'Payer and recipient must be different members',
    path: ['to'],
  });

export const sendGroupReminderSchema = z
  .object({
    fromMemberId: z.string().trim().min(1, 'Debtor member ID is required'),
    toMemberId: z.string().trim().min(1, 'Creditor member ID is required'),
    amount: z.number().int().positive().optional(),
    note: z.string().trim().max(300).optional().default(''),
  })
  .refine((data) => data.fromMemberId !== data.toMemberId, {
    message: 'Debtor and creditor must be different members',
    path: ['toMemberId'],
  });

// Inferred input types
export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;
export type ListGroupsQuery = z.infer<typeof listGroupsQuerySchema>;
export type AddGroupMemberInput = z.infer<typeof addGroupMemberSchema>;
export type RemoveGroupMemberInput = z.infer<typeof removeGroupMemberSchema>;
export type AcceptGroupInviteInput = z.infer<typeof acceptGroupInviteSchema>;
export type CreateGroupExpenseInput = z.infer<typeof createGroupExpenseSchema>;
export type UpdateGroupExpenseInput = z.infer<typeof updateGroupExpenseSchema>;
export type ListGroupExpensesQuery = z.infer<typeof listGroupExpensesQuerySchema>;
export type MirrorGroupExpenseInput = z.infer<typeof mirrorGroupExpenseSchema>;
export type RecordSettlementInput = z.infer<typeof recordSettlementSchema>;
export type SendGroupReminderInput = z.infer<typeof sendGroupReminderSchema>;

// DTOs
export interface GroupMemberDTO {
  memberId: string;
  userId: string | null;
  email: string | null;
  name: string;
  status: GroupMemberStatus;
  joinedAt: string | null;
}

export interface GroupReceiptDTO {
  name: string;
  url: string;
  mimeType?: string;
  sizeBytes?: number;
}

export interface MemberBalanceDTO {
  memberId: string;
  name: string;
  email: string | null;
  status: GroupMemberStatus;
  paidMinor: number;
  owedMinor: number;
  settledOutMinor: number;
  settledInMinor: number;
  /** Positive => owed to member (credit). Negative => member owes group (debt). */
  netBalanceMinor: number;
}

export interface SimplifiedDebtDTO {
  fromMemberId: string;
  fromName: string;
  fromEmail: string | null;
  toMemberId: string;
  toName: string;
  amountMinor: number;
}

export interface GroupBalancesDTO {
  groupId: string;
  currency: CurrencyCode;
  totalSpentMinor: number;
  totalSettledMinor: number;
  unsettledCount: number;
  members: MemberBalanceDTO[];
  simplifiedDebts: SimplifiedDebtDTO[];
}

export interface GroupSummaryCardDTO {
  id: string;
  name: string;
  icon: GroupIconKey;
  color: string;
  currency: CurrencyCode;
  createdBy: string;
  members: GroupMemberDTO[];
  expenseCount: number;
  totalSpentMinor: number;
  myMemberId: string | null;
  myNetBalanceMinor: number;
  unsettledCount: number;
  updatedAt: string;
}

export interface GroupsOverviewResponse {
  items: GroupSummaryCardDTO[];
  summary: {
    groupCount: number;
    youOweMinor: number;
    owedToYouMinor: number;
    netBalanceMinor: number;
    unsettledCount: number;
  };
}

export interface GroupExpenseDTO {
  id: string;
  groupId: string;
  title: string;
  amount: number;
  currency: CurrencyCode;
  paidBy: Array<{ memberId: string; amount: number }>;
  splitType: GroupSplitType;
  splits: Array<{ memberId: string; amount: number; percentage?: number; shares?: number }>;
  category: string;
  date: string;
  notes: string;
  receipt: GroupReceiptDTO | null;
  myShareMinor: number;
  mirroredExpenseId: string | null;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface GroupSettlementDTO {
  id: string;
  groupId: string;
  from: string;
  fromName: string;
  to: string;
  toName: string;
  amount: number;
  currency: CurrencyCode;
  date: string;
  method: GroupSettlementMethod;
  notes: string;
  isPartial: boolean;
  recordedBy: string;
  createdAt: string;
}

export interface GroupActivityDiffDTO {
  field: string;
  before: string;
  after: string;
}

export interface GroupActivityDTO {
  id: string;
  groupId: string;
  action: GroupActivityAction;
  actorUserId: string;
  actorName: string;
  summary: string;
  entityId: string | null;
  changes: GroupActivityDiffDTO[];
  createdAt: string;
}

export interface GroupDetailResponse {
  group: GroupSummaryCardDTO;
  balances: GroupBalancesDTO;
  expenses: GroupExpenseDTO[];
  settlements: GroupSettlementDTO[];
  activities: GroupActivityDTO[];
}

export interface MirrorExpenseResponse {
  groupExpenseId: string;
  personalExpenseId: string;
  amountMinor: number;
  currency: CurrencyCode;
  paymentMethod: PaymentMethod;
}

export interface SendReminderResponse {
  sent: boolean;
  recipientEmail: string;
  recipientName: string;
  amountMinor: number;
  deliveryNote: string;
}
