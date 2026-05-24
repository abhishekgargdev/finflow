import { z } from 'zod';
import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import {
  LOAN_DIRECTIONS,
  LOAN_EMI_FREQUENCIES,
  LOAN_INTEREST_TYPES,
  LOAN_LIMITS,
  LOAN_PAYMENT_TYPES,
  LOAN_STATUSES,
  type LoanDirection,
  type LoanEmiFrequency,
  type LoanInterestType,
  type LoanPaymentType,
  type LoanStatus,
} from '@/constants/loans';

const safeAttachmentUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(700_000)
  .refine(
    (value) => {
      const lower = value.toLowerCase();
      if (lower.startsWith('https://') || lower.startsWith('/')) {
        return true;
      }
      if (
        lower.startsWith('data:image/jpeg;base64,') ||
        lower.startsWith('data:image/png;base64,') ||
        lower.startsWith('data:image/webp;base64,') ||
        lower.startsWith('data:application/pdf;base64,')
      ) {
        return true;
      }
      return false;
    },
    { message: 'Attachment URL must be https://, a relative path, or a valid image/PDF data URL' },
  );

export const loanAttachmentSchema = z.object({
  name: z.string().trim().min(1).max(160),
  url: safeAttachmentUrlSchema,
  size: z.number().int().min(0).max(5 * 1024 * 1024).optional(),
  mimeType: z.string().trim().max(120).optional(),
});

export const loanCounterpartySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Counterparty name is required')
    .max(LOAN_LIMITS.MAX_COUNTERPARTY_NAME_LENGTH),
  phone: z
    .string()
    .trim()
    .max(30)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  email: z
    .string()
    .trim()
    .max(160)
    .optional()
    .nullable()
    .refine(
      (v) => !v || v.length === 0 || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
      'Invalid email address',
    )
    .transform((v) => (v && v.length > 0 ? v.toLowerCase() : null)),
});

export const loanEmiSchema = z.object({
  amount: z.number().int().min(0).max(LOAN_LIMITS.MAX_PRINCIPAL_MINOR).optional(),
  frequency: z.enum(LOAN_EMI_FREQUENCIES).default('monthly'),
  totalInstallments: z
    .number()
    .int()
    .min(LOAN_LIMITS.MIN_EMI_INSTALLMENTS)
    .max(LOAN_LIMITS.MAX_EMI_INSTALLMENTS),
});

export const createLoanSchema = z
  .object({
    direction: z.enum(LOAN_DIRECTIONS),
    counterparty: loanCounterpartySchema,
    principal: z
      .number()
      .int('Principal must be an integer in minor units')
      .min(LOAN_LIMITS.MIN_PRINCIPAL_MINOR, 'Principal must be greater than zero')
      .max(LOAN_LIMITS.MAX_PRINCIPAL_MINOR),
    currency: z.enum(SUPPORTED_CURRENCY_CODES).default(DEFAULT_CURRENCY),
    interestType: z.enum(LOAN_INTEREST_TYPES).default('none'),
    interestRate: z
      .number()
      .min(0, 'Interest rate cannot be negative')
      .max(LOAN_LIMITS.MAX_INTEREST_RATE_PERCENT)
      .default(0),
    startDate: z.coerce.date(),
    dueDate: z.coerce.date().optional().nullable(),
    emi: loanEmiSchema.optional().nullable(),
    notes: z.string().trim().max(LOAN_LIMITS.MAX_NOTES_LENGTH).default(''),
    attachments: z.array(loanAttachmentSchema).max(LOAN_LIMITS.MAX_ATTACHMENTS).default([]),
    notifyCounterpartyOnOverdue: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.dueDate && data.dueDate.getTime() < data.startDate.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dueDate'],
        message: 'Due date cannot be earlier than start date',
      });
    }
    if (data.interestType === 'none' && data.interestRate > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['interestRate'],
        message: 'Set interest type to Simple or Compound when interest rate is above 0%',
      });
    }
  });

export const updateLoanSchema = z
  .object({
    direction: z.enum(LOAN_DIRECTIONS).optional(),
    counterparty: loanCounterpartySchema.optional(),
    principal: z
      .number()
      .int()
      .min(LOAN_LIMITS.MIN_PRINCIPAL_MINOR)
      .max(LOAN_LIMITS.MAX_PRINCIPAL_MINOR)
      .optional(),
    currency: z.enum(SUPPORTED_CURRENCY_CODES).optional(),
    interestType: z.enum(LOAN_INTEREST_TYPES).optional(),
    interestRate: z.number().min(0).max(LOAN_LIMITS.MAX_INTEREST_RATE_PERCENT).optional(),
    startDate: z.coerce.date().optional(),
    dueDate: z.coerce.date().optional().nullable(),
    status: z.enum(LOAN_STATUSES).optional(),
    emi: loanEmiSchema.optional().nullable(),
    notes: z.string().trim().max(LOAN_LIMITS.MAX_NOTES_LENGTH).optional(),
    attachments: z.array(loanAttachmentSchema).max(LOAN_LIMITS.MAX_ATTACHMENTS).optional(),
    notifyCounterpartyOnOverdue: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.startDate && data.dueDate && data.dueDate.getTime() < data.startDate.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dueDate'],
        message: 'Due date cannot be earlier than start date',
      });
    }
  });

export const listLoansQuerySchema = z.object({
  direction: z.enum(LOAN_DIRECTIONS).optional(),
  status: z.enum(LOAN_STATUSES).optional(),
  person: z.string().trim().max(120).optional(),
  search: z.string().trim().max(120).optional(),
  sortBy: z.enum(['dueDate', 'startDate', 'principal', 'createdAt']).default('dueDate'),
  sortOrder: z.enum(['asc', 'desc']).default('asc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(LOAN_LIMITS.MAX_PAGE_SIZE)
    .default(LOAN_LIMITS.DEFAULT_PAGE_SIZE),
});

export const recordLoanPaymentSchema = z
  .object({
    amount: z
      .number()
      .int('Payment amount must be an integer in minor units')
      .min(1, 'Payment amount must be greater than zero')
      .max(LOAN_LIMITS.MAX_PRINCIPAL_MINOR),
    date: z.coerce.date().default(() => new Date()),
    accountId: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
    type: z.enum(LOAN_PAYMENT_TYPES).default('full'),
    notes: z.string().trim().max(500).default(''),
    syncTransaction: z.boolean().default(false),
    categoryId: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
  })
  .superRefine((data, ctx) => {
    if (data.syncTransaction && !data.accountId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['accountId'],
        message: 'Select an account when creating a linked income/expense transaction',
      });
    }
  });

export const deleteLoanPaymentQuerySchema = z.object({
  paymentId: z.string().trim().min(1, 'paymentId is required'),
});

export const sendLoanReminderSchema = z.object({
  notifyOwner: z.boolean().default(false),
  notifyCounterparty: z.boolean().default(true),
  note: z.string().trim().max(300).optional(),
});

export const markLoanNotificationReadSchema = z.object({
  notificationId: z.string().trim().min(1).optional(),
  markAll: z.boolean().default(false),
});

export type CreateLoanInput = z.infer<typeof createLoanSchema>;
export type UpdateLoanInput = z.infer<typeof updateLoanSchema>;
export type ListLoansQuery = z.infer<typeof listLoansQuerySchema>;
export type RecordLoanPaymentInput = z.infer<typeof recordLoanPaymentSchema>;
export type SendLoanReminderInput = z.infer<typeof sendLoanReminderSchema>;
export type LoanAttachmentDTO = z.infer<typeof loanAttachmentSchema>;

export interface LoanCounterpartyDTO {
  name: string;
  phone: string | null;
  email: string | null;
}

export interface LoanEmiDTO {
  amount: number;
  frequency: LoanEmiFrequency;
  totalInstallments: number;
}

export interface LoanPaymentDTO {
  id: string;
  loanId: string;
  amount: number;
  date: string;
  accountId: string | null;
  type: LoanPaymentType;
  notes: string;
  linkedTransactionKind: 'income' | 'expense' | null;
  linkedTransactionId: string | null;
  createdAt: string;
}

export interface AmortizationInstallmentDTO {
  installmentNo: number;
  dueDate: string;
  emiMinor: number;
  principalComponentMinor: number;
  interestComponentMinor: number;
  closingBalanceMinor: number;
  status: 'paid' | 'partial' | 'upcoming' | 'overdue';
}

export interface LoanDTO {
  id: string;
  direction: LoanDirection;
  counterparty: LoanCounterpartyDTO;
  principal: number;
  currency: CurrencyCode;
  interestType: LoanInterestType;
  interestRate: number;
  startDate: string;
  dueDate: string | null;
  status: LoanStatus;
  emi: LoanEmiDTO | null;
  notes: string;
  attachments: LoanAttachmentDTO[];
  notifyCounterpartyOnOverdue: boolean;
  accruedInterestMinor: number;
  totalPayableMinor: number;
  paidPrincipalMinor: number;
  paidInterestMinor: number;
  totalPaidMinor: number;
  outstandingMinor: number;
  repaidPercent: number;
  daysOverdue: number;
  nextDueDate: string | null;
  paymentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface LoanDetailDTO {
  loan: LoanDTO;
  payments: LoanPaymentDTO[];
  amortizationSchedule: AmortizationInstallmentDTO[];
  whatsAppReminderUrl: string;
}

export interface LoanNotificationDTO {
  id: string;
  loanId: string;
  counterpartyName: string;
  direction: LoanDirection;
  title: string;
  message: string;
  outstandingMinor: number;
  currency: CurrencyCode;
  isRead: boolean;
  createdAt: string;
}

export interface LoansSummaryDTO {
  currency: CurrencyCode;
  totalLentPrincipalMinor: number;
  willReceiveMinor: number;
  totalBorrowedPrincipalMinor: number;
  youOweMinor: number;
  netBalanceMinor: number;
  activeCount: number;
  overdueCount: number;
  closedCount: number;
  monthlyEmiOutflowMinor: number;
  unreadNotifications: LoanNotificationDTO[];
}

export interface PersonLedgerDTO {
  key: string;
  name: string;
  phone: string | null;
  email: string | null;
  totalLentMinor: number;
  lentOutstandingMinor: number;
  totalBorrowedMinor: number;
  borrowedOutstandingMinor: number;
  /** Positive = person owes you net; Negative = you owe person net. */
  netBalanceMinor: number;
  activeLoansCount: number;
  overdueCount: number;
  loanCount: number;
  currency: CurrencyCode;
}
