import { getEnv } from '@/config/env';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@/constants/cache';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import { ROUTES } from '@/constants/routes';
import {
  buildLoanOverdueOwnerTemplate,
  buildLoanReminderCounterpartyTemplate,
  sendEmail,
} from '@/lib/email';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { formatMoney } from '@/lib/money';
import { withTransaction } from '@/lib/mongoose';
import { cacheDelete, cacheGet, cacheSet } from '@/lib/redis';
import { accountRepository } from '@/modules/accounts/repository';
import { UserModel } from '@/modules/auth/model';
import { categoryRepository } from '@/modules/categories/repository';
import { expenseService } from '@/modules/expenses/service';
import { incomeService } from '@/modules/income/service';
import {
  aggregatePersonLedgers,
  buildWhatsAppReminderUrl,
  calculateEmiMinor,
  computeLoanMetrics,
  normalizeCounterpartyKey,
  normalizeEmiToMonthlyMinor,
} from '@/modules/loans/calculations';
import {
  LoanPaymentModel,
  type LoanDocument,
  type LoanNotificationDocument,
  type LoanPaymentDocument,
} from '@/modules/loans/model';
import {
  loanNotificationRepository,
  loanPaymentRepository,
  loanRepository,
} from '@/modules/loans/repository';
import type {
  CreateLoanInput,
  ListLoansQuery,
  LoanDTO,
  LoanDetailDTO,
  LoanNotificationDTO,
  LoanPaymentDTO,
  LoansSummaryDTO,
  PersonLedgerDTO,
  RecordLoanPaymentInput,
  SendLoanReminderInput,
  UpdateLoanInput,
} from '@/modules/loans/schema';
import { NotificationService } from '@/modules/notifications/service';
import type { PaginationMeta, SessionUser } from '@/types/api';

function toLoanPaymentDTO(doc: LoanPaymentDocument): LoanPaymentDTO {
  return {
    id: String(doc._id),
    loanId: doc.loanId,
    amount: Math.trunc(doc.amount),
    date: new Date(doc.date).toISOString(),
    accountId: doc.accountId ?? null,
    type: doc.type,
    notes: doc.notes ?? '',
    linkedTransactionKind: doc.linkedTransactionKind ?? null,
    linkedTransactionId: doc.linkedTransactionId ?? null,
    createdAt: new Date(doc.createdAt).toISOString(),
  };
}

function toLoanNotificationDTO(doc: LoanNotificationDocument): LoanNotificationDTO {
  return {
    id: String(doc._id),
    loanId: doc.loanId,
    counterpartyName: doc.counterpartyName,
    direction: doc.direction,
    title: doc.title,
    message: doc.message,
    outstandingMinor: Math.trunc(doc.outstandingMinor),
    currency: doc.currency,
    isRead: Boolean(doc.isRead),
    createdAt: new Date(doc.createdAt).toISOString(),
  };
}

function buildLoanDTO(
  doc: LoanDocument,
  payments: readonly LoanPaymentDocument[],
  asOf: Date = new Date(),
): {
  dto: LoanDTO;
  amortizationSchedule: LoanDetailDTO['amortizationSchedule'];
} {
  const metrics = computeLoanMetrics(
    {
      principal: doc.principal,
      interestType: doc.interestType,
      interestRate: doc.interestRate,
      startDate: new Date(doc.startDate),
      dueDate: doc.dueDate ? new Date(doc.dueDate) : null,
      status: doc.status,
      emi: doc.emi,
    },
    payments.map((p) => ({
      amount: p.amount,
      type: p.type,
      date: new Date(p.date),
    })),
    asOf,
  );

  const dto: LoanDTO = {
    id: String(doc._id),
    direction: doc.direction,
    counterparty: {
      name: doc.counterparty.name,
      phone: doc.counterparty.phone ?? null,
      email: doc.counterparty.email ?? null,
    },
    principal: Math.trunc(doc.principal),
    currency: doc.currency,
    interestType: doc.interestType,
    interestRate: doc.interestRate,
    startDate: new Date(doc.startDate).toISOString(),
    dueDate: doc.dueDate ? new Date(doc.dueDate).toISOString() : null,
    status: metrics.derivedStatus,
    emi: doc.emi
      ? {
          amount: Math.trunc(doc.emi.amount),
          frequency: doc.emi.frequency,
          totalInstallments: doc.emi.totalInstallments,
        }
      : null,
    notes: doc.notes ?? '',
    attachments: doc.attachments ?? [],
    notifyCounterpartyOnOverdue: Boolean(doc.notifyCounterpartyOnOverdue),
    accruedInterestMinor: metrics.accruedInterestMinor,
    totalPayableMinor: metrics.totalPayableMinor,
    paidPrincipalMinor: metrics.paidPrincipalMinor,
    paidInterestMinor: metrics.paidInterestMinor,
    totalPaidMinor: metrics.totalPaidMinor,
    outstandingMinor: metrics.outstandingMinor,
    repaidPercent: metrics.repaidPercent,
    daysOverdue: metrics.daysOverdue,
    nextDueDate: metrics.nextDueDate ? metrics.nextDueDate.toISOString() : null,
    paymentCount: payments.length,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };

  return { dto, amortizationSchedule: metrics.amortizationSchedule };
}

function groupPaymentsByLoan(
  payments: readonly LoanPaymentDocument[],
): Map<string, LoanPaymentDocument[]> {
  const map = new Map<string, LoanPaymentDocument[]>();
  for (const payment of payments) {
    const existing = map.get(payment.loanId);
    if (existing) {
      existing.push(payment);
    } else {
      map.set(payment.loanId, [payment]);
    }
  }
  return map;
}

async function invalidateLoanCaches(userId: string): Promise<void> {
  await cacheDelete(
    CACHE_KEYS.LOANS_SUMMARY(userId),
    CACHE_KEYS.LOANS_PEOPLE(userId),
    CACHE_KEYS.DASHBOARD_SUMMARY(userId),
  );
}

function formatShortUtcDate(date: Date | string | null): string | null {
  if (!date) return null;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

export const loansService = {
  async listLoans(
    userId: string,
    query: ListLoansQuery,
  ): Promise<{ items: LoanDTO[]; pagination: PaginationMeta }> {
    const docs = await loanRepository.findAllForUser(userId, {
      direction: query.direction,
      person: query.person,
      search: query.search,
    });

    const loanIds = docs.map((d) => String(d._id));
    const payments = await loanPaymentRepository.findByLoanIds(userId, loanIds);
    const paymentsMap = groupPaymentsByLoan(payments);
    const now = new Date();

    let computed = docs.map(
      (doc) => buildLoanDTO(doc, paymentsMap.get(String(doc._id)) ?? [], now).dto,
    );

    if (query.status) {
      computed = computed.filter((item) => item.status === query.status);
    }

    const dir = query.sortOrder === 'desc' ? -1 : 1;
    computed.sort((a, b) => {
      if (query.sortBy === 'principal') {
        return (a.principal - b.principal) * dir;
      }
      if (query.sortBy === 'startDate') {
        return (new Date(a.startDate).getTime() - new Date(b.startDate).getTime()) * dir;
      }
      if (query.sortBy === 'createdAt') {
        return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * dir;
      }
      const aDue = a.nextDueDate ? new Date(a.nextDueDate).getTime() : Number.MAX_SAFE_INTEGER;
      const bDue = b.nextDueDate ? new Date(b.nextDueDate).getTime() : Number.MAX_SAFE_INTEGER;
      return (aDue - bDue) * dir;
    });

    const total = computed.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const offset = (query.page - 1) * query.limit;
    const items = computed.slice(offset, offset + query.limit);

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPrevPage: query.page > 1,
      },
    };
  },

  async getLoanDetail(userId: string, loanId: string): Promise<LoanDetailDTO> {
    const doc = await loanRepository.findById(userId, loanId);
    if (!doc) throw new NotFoundError('Loan');

    const payments = await loanPaymentRepository.findByLoanIds(userId, [loanId]);
    const { dto, amortizationSchedule } = buildLoanDTO(doc, payments);

    const whatsAppReminderUrl = buildWhatsAppReminderUrl({
      phone: dto.counterparty.phone,
      counterpartyName: dto.counterparty.name,
      direction: dto.direction,
      formattedOutstanding: formatMoney(dto.outstandingMinor, { currency: dto.currency }),
      dueDateLabel: formatShortUtcDate(dto.nextDueDate ?? dto.dueDate),
    });

    return {
      loan: dto,
      payments: payments.map(toLoanPaymentDTO),
      amortizationSchedule,
      whatsAppReminderUrl,
    };
  },

  async createLoan(userId: string, input: CreateLoanInput): Promise<LoanDTO> {
    const principal = Math.trunc(input.principal);
    const interestRate = input.interestType === 'none' ? 0 : input.interestRate;

    let emiRecord: LoanDocument['emi'] = null;
    if (input.emi) {
      const emiAmount =
        input.emi.amount && input.emi.amount > 0
          ? Math.trunc(input.emi.amount)
          : calculateEmiMinor({
              principalMinor: principal,
              annualRatePercent: interestRate,
              totalInstallments: input.emi.totalInstallments,
              frequency: input.emi.frequency,
            });
      emiRecord = {
        amount: emiAmount,
        frequency: input.emi.frequency,
        totalInstallments: input.emi.totalInstallments,
      };
    }

    const now = new Date();
    const initialStatus =
      input.dueDate && input.dueDate.getTime() < now.getTime() ? 'overdue' : 'active';

    const created = await loanRepository.create(userId, {
      direction: input.direction,
      counterparty: {
        name: input.counterparty.name.trim(),
        normalizedName: normalizeCounterpartyKey(input.counterparty.name),
        phone: input.counterparty.phone ?? null,
        email: input.counterparty.email ?? null,
      },
      principal,
      currency: input.currency,
      interestType: input.interestType,
      interestRate,
      startDate: input.startDate,
      dueDate: input.dueDate ?? null,
      status: initialStatus,
      emi: emiRecord,
      notes: input.notes ?? '',
      attachments: input.attachments ?? [],
      notifyCounterpartyOnOverdue: Boolean(input.notifyCounterpartyOnOverdue),
      lastOverdueNotifiedAt: null,
      deletedAt: null,
    } as Partial<LoanDocument>);

    await invalidateLoanCaches(userId);
    return buildLoanDTO(created, []).dto;
  },

  async updateLoan(userId: string, loanId: string, input: UpdateLoanInput): Promise<LoanDTO> {
    const existing = await loanRepository.findById(userId, loanId);
    if (!existing) throw new NotFoundError('Loan');

    const nextStartDate = input.startDate ?? new Date(existing.startDate);
    const nextDueDate = input.dueDate !== undefined ? input.dueDate : existing.dueDate;
    if (nextDueDate && nextDueDate.getTime() < nextStartDate.getTime()) {
      throw new ValidationError('Due date cannot be earlier than start date');
    }

    const nextPrincipal =
      input.principal !== undefined ? Math.trunc(input.principal) : existing.principal;
    const nextInterestType = input.interestType ?? existing.interestType;
    const nextInterestRate =
      nextInterestType === 'none'
        ? 0
        : input.interestRate !== undefined
          ? input.interestRate
          : existing.interestRate;

    let nextEmi = existing.emi;
    if (input.emi === null) {
      nextEmi = null;
    } else if (input.emi) {
      const emiAmount =
        input.emi.amount && input.emi.amount > 0
          ? Math.trunc(input.emi.amount)
          : calculateEmiMinor({
              principalMinor: nextPrincipal,
              annualRatePercent: nextInterestRate,
              totalInstallments: input.emi.totalInstallments,
              frequency: input.emi.frequency,
            });
      nextEmi = {
        amount: emiAmount,
        frequency: input.emi.frequency,
        totalInstallments: input.emi.totalInstallments,
      };
    }

    const nextCounterparty = input.counterparty
      ? {
          name: input.counterparty.name.trim(),
          normalizedName: normalizeCounterpartyKey(input.counterparty.name),
          phone: input.counterparty.phone ?? null,
          email: input.counterparty.email ?? null,
        }
      : existing.counterparty;

    const updated = await loanRepository.updateById(userId, loanId, {
      $set: {
        direction: input.direction ?? existing.direction,
        counterparty: nextCounterparty,
        principal: nextPrincipal,
        currency: input.currency ?? existing.currency,
        interestType: nextInterestType,
        interestRate: nextInterestRate,
        startDate: nextStartDate,
        dueDate: nextDueDate ?? null,
        status: input.status ?? existing.status,
        emi: nextEmi,
        notes: input.notes !== undefined ? input.notes : existing.notes,
        attachments: input.attachments !== undefined ? input.attachments : existing.attachments,
        notifyCounterpartyOnOverdue:
          input.notifyCounterpartyOnOverdue !== undefined
            ? input.notifyCounterpartyOnOverdue
            : existing.notifyCounterpartyOnOverdue,
      },
    });

    if (!updated) throw new NotFoundError('Loan');
    const payments = await loanPaymentRepository.findByLoanIds(userId, [loanId]);

    // Sync persisted status with derived metrics unless explicitly closed
    const { dto } = buildLoanDTO(updated, payments);
    if (dto.status !== updated.status) {
      await loanRepository.updateStatus(userId, loanId, dto.status);
    }

    await invalidateLoanCaches(userId);
    return dto;
  },

  async deleteLoan(userId: string, loanId: string): Promise<{ id: string }> {
    const existing = await loanRepository.findById(userId, loanId);
    if (!existing) throw new NotFoundError('Loan');

    const now = new Date();
    await loanRepository.softDeleteById(userId, loanId);
    // Keep child payments aligned with Trash restore semantics (trash/service.ts expects soft-deleted children)
    await LoanPaymentModel.updateMany(
      { userId, loanId, deletedAt: null },
      { $set: { deletedAt: now } },
    ).exec();
    await invalidateLoanCaches(userId);
    return { id: loanId };
  },

  async listPayments(userId: string, loanId: string): Promise<LoanPaymentDTO[]> {
    const existing = await loanRepository.findById(userId, loanId);
    if (!existing) throw new NotFoundError('Loan');

    const payments = await loanPaymentRepository.findByLoanIds(userId, [loanId]);
    return payments.map(toLoanPaymentDTO);
  },

  async recordPayment(
    userId: string,
    loanId: string,
    input: RecordLoanPaymentInput,
  ): Promise<{ payment: LoanPaymentDTO; loan: LoanDTO }> {
    const loan = await loanRepository.findById(userId, loanId);
    if (!loan) throw new NotFoundError('Loan');

    if (input.accountId) {
      const account = await accountRepository.findById(userId, input.accountId);
      if (!account || account.isArchived) {
        throw new ValidationError('Selected account is unavailable or archived');
      }
    }

    let linkedTransactionKind: 'income' | 'expense' | null = null;
    let linkedTransactionId: string | null = null;

    if (input.syncTransaction && input.accountId) {
      const catType = loan.direction === 'lent' ? 'income' : 'expense';
      let targetCategoryId = input.categoryId ?? null;

      if (!targetCategoryId) {
        const categories = await categoryRepository.findAllForTree(userId, {
          type: catType,
          includeArchived: false,
        });
        const preferredNames =
          catType === 'income'
            ? ['loan repayment', 'other income', 'other']
            : ['emi', 'loan', 'debt', 'other'];
        const matched =
          categories.find((c) => preferredNames.includes(c.name.trim().toLowerCase())) ??
          categories[0];

        if (!matched) {
          throw new ValidationError(
            `Create an active ${catType} category before syncing loan payments to transactions`,
          );
        }
        targetCategoryId = String(matched._id);
      }

      if (loan.direction === 'lent') {
        const inc = await incomeService.createIncome(userId, {
          accountId: input.accountId,
          categoryId: targetCategoryId,
          amount: Math.trunc(input.amount),
          currency: loan.currency,
          date: input.date.toISOString(),
          title: `Loan repayment from ${loan.counterparty.name}`,
          notes: input.notes || `Loan repayment (${input.type})`,
          tags: ['loan-repayment'],
          attachments: [],
          isRecurring: false,
          recurrenceRule: null,
          status: 'received',
        });
        linkedTransactionKind = 'income';
        linkedTransactionId = inc.id;
      } else {
        const exp = await expenseService.create(userId, {
          accountId: input.accountId,
          categoryId: targetCategoryId,
          subCategoryId: null,
          amount: Math.trunc(input.amount),
          currency: loan.currency,
          date: input.date,
          merchant: `Loan repayment to ${loan.counterparty.name}`,
          notes: input.notes || `Loan repayment (${input.type})`,
          tags: ['loan-repayment'],
          paymentMethod: 'netbanking',
          attachments: [],
          isRecurring: false,
          recurrenceRule: null,
          isSplit: false,
          groupExpenseId: null,
        });
        linkedTransactionKind = 'expense';
        linkedTransactionId = exp.expense.id;
      }
    }

    let createdPayment: LoanPaymentDocument;
    let updatedLoanDto: LoanDTO;
    try {
      const txResult = await withTransaction(async (session) => {
        const paymentDoc = await loanPaymentRepository.create(
          {
            userId,
            loanId,
            amount: Math.trunc(input.amount),
            date: input.date,
            accountId: input.accountId ?? null,
            type: input.type,
            notes: input.notes ?? '',
            linkedTransactionKind,
            linkedTransactionId,
          },
          session,
        );

        const allPayments = await loanPaymentRepository.findByLoanIds(userId, [loanId], session);
        const { dto } = buildLoanDTO(loan, allPayments);

        await loanRepository.updateStatus(userId, loanId, dto.status, {}, session);
        return { createdPayment: paymentDoc, updatedLoanDto: dto };
      });
      createdPayment = txResult.createdPayment;
      updatedLoanDto = txResult.updatedLoanDto;
    } catch (error) {
      // Compensate linked ledger transaction so partial failure never leaves an orphan row or drifted balance
      if (linkedTransactionId && linkedTransactionKind === 'income') {
        await incomeService
          .deleteIncome(userId, linkedTransactionId)
          .catch((rollbackErr) =>
            logger.warn('Failed to roll back linked loan income entry', { rollbackErr }),
          );
      } else if (linkedTransactionId && linkedTransactionKind === 'expense') {
        await expenseService
          .remove(userId, linkedTransactionId)
          .catch((rollbackErr) =>
            logger.warn('Failed to roll back linked loan expense entry', { rollbackErr }),
          );
      }
      throw error;
    }

    await invalidateLoanCaches(userId);
    return {
      payment: toLoanPaymentDTO(createdPayment),
      loan: updatedLoanDto,
    };
  },

  async deletePayment(
    userId: string,
    loanId: string,
    paymentId: string,
  ): Promise<{ deletedPaymentId: string; loan: LoanDTO }> {
    const loan = await loanRepository.findById(userId, loanId);
    if (!loan) throw new NotFoundError('Loan');

    const existing = await loanPaymentRepository.findById(userId, loanId, paymentId);
    if (!existing) throw new NotFoundError('Loan payment');

    const updatedLoanDto = await withTransaction(async (session) => {
      await loanPaymentRepository.softDelete(userId, loanId, paymentId, session);
      const remaining = await loanPaymentRepository.findByLoanIds(userId, [loanId], session);
      // Allow re-opening a previously closed loan if payment deletion creates an outstanding balance
      const { dto } = buildLoanDTO({ ...loan, status: 'active' }, remaining);
      await loanRepository.updateStatus(userId, loanId, dto.status, {}, session);
      return dto;
    });

    // Reverse linked Income/Expense entry & account balance if this payment originally synced one
    if (existing.linkedTransactionId && existing.linkedTransactionKind === 'income') {
      await incomeService.deleteIncome(userId, existing.linkedTransactionId).catch((err) =>
        logger.warn('Linked loan repayment income could not be reversed on payment delete', {
          loanId,
          paymentId,
          err,
        }),
      );
    } else if (existing.linkedTransactionId && existing.linkedTransactionKind === 'expense') {
      await expenseService.remove(userId, existing.linkedTransactionId).catch((err) =>
        logger.warn('Linked loan repayment expense could not be reversed on payment delete', {
          loanId,
          paymentId,
          err,
        }),
      );
    }

    await invalidateLoanCaches(userId);
    return { deletedPaymentId: paymentId, loan: updatedLoanDto };
  },

  async getSummary(
    userId: string,
    defaultCurrency: CurrencyCode = DEFAULT_CURRENCY,
  ): Promise<LoansSummaryDTO> {
    const cacheKey = CACHE_KEYS.LOANS_SUMMARY(userId);
    const cached = await cacheGet<LoansSummaryDTO>(cacheKey);
    if (cached) return cached;

    const [docs, unreadNotifications] = await Promise.all([
      loanRepository.findAllForUser(userId),
      loanNotificationRepository.findUnreadByUser(userId, 15),
    ]);

    const loanIds = docs.map((d) => String(d._id));
    const payments = await loanPaymentRepository.findByLoanIds(userId, loanIds);
    const paymentsMap = groupPaymentsByLoan(payments);
    const now = new Date();

    let totalLentPrincipalMinor = 0;
    let willReceiveMinor = 0;
    let totalBorrowedPrincipalMinor = 0;
    let youOweMinor = 0;
    let activeCount = 0;
    let overdueCount = 0;
    let closedCount = 0;
    let monthlyEmiOutflowMinor = 0;

    for (const doc of docs) {
      const { dto } = buildLoanDTO(doc, paymentsMap.get(String(doc._id)) ?? [], now);

      if (dto.direction === 'lent') {
        totalLentPrincipalMinor += dto.principal;
        willReceiveMinor += dto.outstandingMinor;
      } else {
        totalBorrowedPrincipalMinor += dto.principal;
        youOweMinor += dto.outstandingMinor;
        if (dto.status !== 'closed' && dto.emi) {
          monthlyEmiOutflowMinor += normalizeEmiToMonthlyMinor(dto.emi.amount, dto.emi.frequency);
        }
      }

      if (dto.status === 'closed') {
        closedCount += 1;
      } else {
        activeCount += 1;
        if (dto.status === 'overdue') overdueCount += 1;
      }
    }

    const summary: LoansSummaryDTO = {
      currency: docs[0]?.currency ?? defaultCurrency,
      totalLentPrincipalMinor,
      willReceiveMinor,
      totalBorrowedPrincipalMinor,
      youOweMinor,
      netBalanceMinor: willReceiveMinor - youOweMinor,
      activeCount,
      overdueCount,
      closedCount,
      monthlyEmiOutflowMinor,
      unreadNotifications: unreadNotifications.map(toLoanNotificationDTO),
    };

    await cacheSet(cacheKey, summary, CACHE_TTL_SECONDS.LOANS_SUMMARY);
    return summary;
  },

  async getPeopleLedger(userId: string): Promise<PersonLedgerDTO[]> {
    const cacheKey = CACHE_KEYS.LOANS_PEOPLE(userId);
    const cached = await cacheGet<PersonLedgerDTO[]>(cacheKey);
    if (cached) return cached;

    const docs = await loanRepository.findAllForUser(userId);
    const loanIds = docs.map((d) => String(d._id));
    const payments = await loanPaymentRepository.findByLoanIds(userId, loanIds);
    const paymentsMap = groupPaymentsByLoan(payments);
    const now = new Date();

    const computedLoans = docs.map(
      (doc) => buildLoanDTO(doc, paymentsMap.get(String(doc._id)) ?? [], now).dto,
    );

    const ledger = aggregatePersonLedgers(computedLoans);
    await cacheSet(cacheKey, ledger, CACHE_TTL_SECONDS.LOANS_PEOPLE);
    return ledger;
  },

  async markNotificationsRead(
    userId: string,
    options: { notificationId?: string; markAll?: boolean },
  ): Promise<{ updatedCount: number }> {
    const updatedCount = await loanNotificationRepository.markRead(userId, options);
    await cacheDelete(CACHE_KEYS.LOANS_SUMMARY(userId));
    return { updatedCount };
  },

  async sendReminder(
    user: SessionUser,
    loanId: string,
    input: SendLoanReminderInput,
  ): Promise<{
    ownerEmailSent: boolean;
    counterpartyEmailSent: boolean;
    whatsAppReminderUrl: string;
  }> {
    const detail = await this.getLoanDetail(user.id, loanId);
    const { loan, whatsAppReminderUrl } = detail;

    if (loan.outstandingMinor <= 0 || loan.status === 'closed') {
      throw new ValidationError('This loan is already settled');
    }

    const formattedOutstanding = formatMoney(loan.outstandingMinor, { currency: loan.currency });
    const dueDateLabel = formatShortUtcDate(loan.nextDueDate ?? loan.dueDate);
    const appUrl = getEnv().APP_URL ?? 'http://localhost:3000';
    const loanUrl = `${appUrl.replace(/\/$/, '')}${ROUTES.LOANS}/${loan.id}`;

    let ownerEmailSent = false;
    let counterpartyEmailSent = false;

    if (input.notifyCounterparty) {
      if (!loan.counterparty.email) {
        throw new ValidationError(
          `Add an email address for ${loan.counterparty.name} to send email reminders, or share via WhatsApp`,
        );
      }
      const template = buildLoanReminderCounterpartyTemplate({
        senderName: user.name,
        counterpartyName: loan.counterparty.name,
        formattedOutstanding,
        dueDateLabel,
        note: input.note,
      });
      try {
        await sendEmail({ to: loan.counterparty.email, ...template });
        counterpartyEmailSent = true;
      } catch (error) {
        logger.warn('Loan counterparty reminder email skipped (SMTP unavailable)', {
          loanId,
          error,
        });
      }
    }

    if (input.notifyOwner) {
      const template = buildLoanOverdueOwnerTemplate({
        ownerName: user.name,
        counterpartyName: loan.counterparty.name,
        direction: loan.direction,
        formattedOutstanding,
        dueDateLabel: dueDateLabel ?? 'Today',
        daysOverdue: Math.max(0, loan.daysOverdue),
        loanUrl,
      });
      try {
        const res = await NotificationService.notify(user.id, {
          type: 'loan_due',
          severity: loan.daysOverdue > 0 ? 'warning' : 'info',
          title:
            loan.direction === 'lent'
              ? `Reminder: ${loan.counterparty.name} owes ${formattedOutstanding}`
              : `Reminder: ${formattedOutstanding} due to ${loan.counterparty.name}`,
          body: `Outstanding balance ${formattedOutstanding}${dueDateLabel ? ` (due ${dueDateLabel})` : ''}.`,
          link: `${ROUTES.LOANS}/${loan.id}`,
          emailTemplate: template,
          metadata: { loanId: loan.id, direction: loan.direction },
        });
        ownerEmailSent = res.delivery.email === 'sent';
      } catch (error) {
        logger.warn('Loan owner reminder notification failed', {
          loanId,
          error,
        });
      }
    }

    return { ownerEmailSent, counterpartyEmailSent, whatsAppReminderUrl };
  },

  /**
   * Idempotent daily cron job detecting overdue loans, flipping status to `overdue`,
   * creating in-app notifications (deduplicated per loan + UTC day), and dispatching Nodemailer alerts.
   */
  async processOverdueCron(now: Date = new Date()): Promise<{
    scanned: number;
    markedOverdue: number;
    notificationsCreated: number;
    ownerEmailsSent: number;
    counterpartyEmailsSent: number;
  }> {
    const candidates = await loanRepository.findOpenLoansPastDue(now, 500);
    if (candidates.length === 0) {
      return {
        scanned: 0,
        markedOverdue: 0,
        notificationsCreated: 0,
        ownerEmailsSent: 0,
        counterpartyEmailsSent: 0,
      };
    }

    const loanIds = candidates.map((l) => String(l._id));
    const allPayments = await loanPaymentRepository.findByLoanIdsGlobal(loanIds);
    const paymentsByLoan = groupPaymentsByLoan(allPayments);

    const userIds = [...new Set(candidates.map((l) => l.userId))];
    const users = await UserModel.find({ _id: { $in: userIds }, deletedAt: null })
      .select({ name: 1, email: 1 })
      .lean<Array<{ _id: unknown; name: string; email: string }>>()
      .exec();
    const userMap = new Map(users.map((u) => [String(u._id), u]));

    const dayKey = now.toISOString().slice(0, 10);
    const appUrl = getEnv().APP_URL ?? 'http://localhost:3000';

    let markedOverdue = 0;
    let notificationsCreated = 0;
    let ownerEmailsSent = 0;
    let counterpartyEmailsSent = 0;
    const touchedUsers = new Set<string>();

    for (const loan of candidates) {
      const loanId = String(loan._id);
      const { dto } = buildLoanDTO(loan, paymentsByLoan.get(loanId) ?? [], now);

      if (dto.outstandingMinor <= 0) {
        if (loan.status !== 'closed') {
          await loanRepository.updateStatus(loan.userId, loanId, 'closed');
          touchedUsers.add(loan.userId);
        }
        continue;
      }

      if (dto.status !== 'overdue') continue;

      if (loan.status !== 'overdue') {
        await loanRepository.updateStatus(loan.userId, loanId, 'overdue', {
          lastOverdueNotifiedAt: now,
        });
        markedOverdue += 1;
        touchedUsers.add(loan.userId);
      }

      const idempotencyKey = `loan-overdue:${loanId}:${dayKey}`;
      const formattedOutstanding = formatMoney(dto.outstandingMinor, { currency: dto.currency });
      const dueDateLabel = formatShortUtcDate(dto.nextDueDate ?? dto.dueDate) ?? dayKey;

      const notif = await loanNotificationRepository.createIdempotent({
        userId: loan.userId,
        loanId,
        idempotencyKey,
        counterpartyName: dto.counterparty.name,
        direction: dto.direction,
        title:
          dto.direction === 'lent'
            ? `${dto.counterparty.name} repayment overdue`
            : `Loan due to ${dto.counterparty.name}`,
        message: `${formattedOutstanding} is ${dto.daysOverdue} day${dto.daysOverdue === 1 ? '' : 's'} overdue (due ${dueDateLabel}).`,
        outstandingMinor: dto.outstandingMinor,
        currency: dto.currency,
        isRead: false,
      });

      if (!notif.created) {
        // Already notified today for this loan — keep cron strictly idempotent
        continue;
      }

      notificationsCreated += 1;
      touchedUsers.add(loan.userId);

      const owner = userMap.get(loan.userId);
      try {
        const ownerTpl = owner
          ? buildLoanOverdueOwnerTemplate({
              ownerName: owner.name,
              counterpartyName: dto.counterparty.name,
              direction: dto.direction,
              formattedOutstanding,
              dueDateLabel,
              daysOverdue: dto.daysOverdue,
              loanUrl: `${appUrl.replace(/\/$/, '')}${ROUTES.LOANS}/${loanId}`,
            })
          : undefined;
        const notifyRes = await NotificationService.notify(loan.userId, {
          type: 'loan_due',
          severity: dto.daysOverdue >= 7 ? 'critical' : 'warning',
          title:
            dto.direction === 'lent'
              ? `${dto.counterparty.name} repayment overdue`
              : `Loan due to ${dto.counterparty.name}`,
          body: `${formattedOutstanding} is ${dto.daysOverdue} day${dto.daysOverdue === 1 ? '' : 's'} overdue (due ${dueDateLabel}).`,
          link: `${ROUTES.LOANS}/${loanId}`,
          dedupeKey: idempotencyKey,
          emailTemplate: ownerTpl,
          metadata: { loanId, daysOverdue: dto.daysOverdue },
        });
        if (notifyRes.delivery.email === 'sent') {
          ownerEmailsSent += 1;
        }
      } catch (error) {
        logger.warn('Overdue owner notification failed during cron', { loanId, error });
      }

      if (
        dto.direction === 'lent' &&
        dto.notifyCounterpartyOnOverdue &&
        dto.counterparty.email &&
        owner
      ) {
        try {
          const cpTpl = buildLoanReminderCounterpartyTemplate({
            senderName: owner.name,
            counterpartyName: dto.counterparty.name,
            formattedOutstanding,
            dueDateLabel,
          });
          await sendEmail({ to: dto.counterparty.email, ...cpTpl });
          counterpartyEmailsSent += 1;
        } catch (error) {
          logger.warn('Overdue counterparty email failed during cron', { loanId, error });
        }
      }
    }

    await Promise.all([...touchedUsers].map((uid) => invalidateLoanCaches(uid)));

    return {
      scanned: candidates.length,
      markedOverdue,
      notificationsCreated,
      ownerEmailsSent,
      counterpartyEmailsSent,
    };
  },
};
