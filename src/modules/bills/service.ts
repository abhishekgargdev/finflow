import { z } from 'zod';
import { BILL_LIMITS, type BillPaymentStatus, type CalendarEventKind } from '@/constants/bills';
import { CACHE_KEYS } from '@/constants/cache';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import { ROUTES } from '@/constants/routes';
import { aiService, stripPiiForAi } from '@/lib/ai';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { formatMoney } from '@/lib/money';
import { connectToDatabase, withTransaction } from '@/lib/mongoose';
import { bumpCacheVersion, cacheDelete } from '@/lib/redis';
import { AccountModel, type AccountDocument } from '@/modules/accounts/model';
import { UserModel } from '@/modules/auth/model';
import { CategoryModel, type CategoryDocument } from '@/modules/categories/model';
import { normalizeMerchantKey } from '@/modules/expenses/calculations';
import { ExpenseModel } from '@/modules/expenses/model';
import { IncomeModel, type IncomeDocument } from '@/modules/income/model';
import { HoldingModel, type HoldingDocument } from '@/modules/investments/model';
import { LoanModel, type LoanDocument } from '@/modules/loans/model';
import { NotificationService } from '@/modules/notifications/service';
import {
  addUtcDays,
  buildDeterministicUnusedHints,
  clampUtcMonthDay,
  detectRecurringSubscriptionsFromExpenses,
  diffUtcDays,
  generateBillOccurrencesInRange,
  matchReminderTrigger,
  normalizeBillCadenceCost,
  resolveNextBillCycle,
  toUtcDateKey,
  toUtcDayStart,
  type SubscriptionAuditInput,
} from './calculations';
import {
  BillModel,
  BillPaymentModel,
  type BillDocument,
  type BillPaymentDocument,
  type PriceChangeRecord,
} from './model';
import { billPaymentRepository, billRepository } from './repository';
import type {
  BillDTO,
  BillPaymentDTO,
  BillsInsightsDTO,
  BillsListResponseDTO,
  BillsQueryInput,
  BillsSummaryDTO,
  CalendarEventDTO,
  CalendarQueryInput,
  CalendarResponseDTO,
  CreateBillInput,
  PayBillInput,
  RescheduleCalendarEventInput,
  SkipOrSnoozeBillInput,
  UnusedSubscriptionHintDTO,
  UpdateBillInput,
} from './schema';

const aiUnusedHintsResponseSchema = z.object({
  hints: z
    .array(
      z.object({
        billId: z.string().min(1),
        reason: z.string().min(4).max(260),
        suggestedAction: z.string().min(4).max(220),
      }),
    )
    .max(6),
});

function toMonthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function mapPaymentToDto(doc: BillPaymentDocument): BillPaymentDTO {
  return {
    id: String(doc._id),
    billId: doc.billId,
    dueDate: doc.dueDate.toISOString(),
    dueDateKey: doc.dueDateKey,
    paidDate: doc.paidDate ? doc.paidDate.toISOString() : null,
    amount: doc.amount,
    currency: doc.currency,
    expenseId: doc.expenseId ?? null,
    status: doc.status,
    snoozedUntil: doc.snoozedUntil ? doc.snoozedUntil.toISOString() : null,
    notes: doc.notes ?? '',
    createdAt: doc.createdAt.toISOString(),
  };
}

function mapPriceHistory(entries: readonly PriceChangeRecord[]) {
  return [...entries]
    .sort((a, b) => b.changedAt.getTime() - a.changedAt.getTime())
    .map((entry) => {
      const deltaMinor = entry.newAmount - entry.previousAmount;
      const deltaPercent =
        entry.previousAmount > 0 ? Math.round((deltaMinor / entry.previousAmount) * 1000) / 10 : 0;
      return {
        previousAmount: entry.previousAmount,
        newAmount: entry.newAmount,
        deltaMinor,
        deltaPercent,
        changedAt: entry.changedAt.toISOString(),
        note: entry.note ?? '',
      };
    });
}

function dedupeReminderDays(days: readonly number[] | undefined): number[] {
  const clean = new Set<number>();
  for (const d of days ?? BILL_LIMITS.DEFAULT_REMINDER_DAYS) {
    const int = Math.trunc(d);
    if (int >= 0 && int <= BILL_LIMITS.MAX_REMINDER_DAYS) {
      clean.add(int);
    }
  }
  return [...clean].sort((a, b) => b - a);
}

/**
 * Generates UTC dates for a monthly day-of-month (e.g., credit card dueDay, SIP dayOfMonth, salary day)
 * inside [rangeStart, rangeEnd].
 */
function generateMonthlyDayOccurrences(
  dayOfMonth: number,
  rangeStart: Date,
  rangeEnd: Date,
  minDate?: Date | null,
): Date[] {
  const start = toUtcDayStart(rangeStart);
  const end = toUtcDayStart(rangeEnd);
  const floor = minDate ? toUtcDayStart(minDate) : null;
  const results: Date[] = [];

  let year = start.getUTCFullYear();
  let month = start.getUTCMonth();
  let guard = 0;

  while (guard < 24) {
    guard += 1;
    const candidate = clampUtcMonthDay(year, month, dayOfMonth);
    if (candidate > end) break;
    if (candidate >= start && (!floor || candidate >= floor)) {
      results.push(candidate);
    }
    const next = year * 12 + month + 1;
    year = Math.floor(next / 12);
    month = next % 12;
  }

  return results;
}

export class BillsService {
  private async invalidateFinanceCaches(userId: string, refDate: Date = new Date()): Promise<void> {
    const monthKey = toMonthKey(refDate);
    await Promise.all([
      cacheDelete(CACHE_KEYS.BILLS_SUMMARY(userId)),
      cacheDelete(CACHE_KEYS.DASHBOARD_SUMMARY(userId)),
      bumpCacheVersion(CACHE_KEYS.DASHBOARD_VERSION(userId)),
      cacheDelete(CACHE_KEYS.EXPENSE_SUMMARY(userId, monthKey)),
      cacheDelete(CACHE_KEYS.BUDGETS_OVERVIEW(userId, monthKey)),
      cacheDelete(CACHE_KEYS.ACCOUNT_BALANCES(userId)),
    ]).catch((err) => logger.warn('Bill cache invalidation partial failure', { userId, err }));
  }

  private async verifyAccountAndCategoryOwnership(
    userId: string,
    accountId: string | null | undefined,
    categoryId: string | null | undefined,
  ): Promise<{ account: AccountDocument | null; category: CategoryDocument | null }> {
    const [account, category] = await Promise.all([
      accountId
        ? AccountModel.findOne({ _id: accountId, userId, deletedAt: null })
            .lean<AccountDocument | null>()
            .exec()
        : Promise.resolve(null),
      categoryId
        ? CategoryModel.findOne({ _id: categoryId, userId, deletedAt: null })
            .lean<CategoryDocument | null>()
            .exec()
        : Promise.resolve(null),
    ]);

    if (accountId && !account) {
      throw new ValidationError('Selected account does not exist or is archived');
    }
    if (categoryId && !category) {
      throw new ValidationError('Selected category does not exist');
    }

    return { account, category };
  }

  private hydrateBillDto(
    doc: BillDocument,
    payments: readonly BillPaymentDocument[],
    accountMap: ReadonlyMap<string, string>,
    categoryMap: ReadonlyMap<string, string>,
    now: Date,
  ): BillDTO {
    const { monthlyMinor, yearlyMinor } = normalizeBillCadenceCost(
      doc.amount,
      doc.frequency,
      doc.customIntervalDays,
    );

    const cycle =
      doc.status === 'active'
        ? resolveNextBillCycle(
            {
              frequency: doc.frequency,
              customIntervalDays: doc.customIntervalDays,
              dueDay: doc.dueDay,
              dueDate: doc.dueDate,
              startDate: doc.startDate,
              endDate: doc.endDate,
              dueDateOverrides: doc.dueDateOverrides,
            },
            payments.map((p) => ({
              dueDateKey: p.dueDateKey,
              status: p.status,
              snoozedUntil: p.snoozedUntil,
            })),
            now,
          )
        : {
            nextDueDate: null,
            originalDueDateKey: null,
            daysUntilDue: null,
            status: 'upcoming' as BillPaymentStatus,
            snoozedUntil: null,
          };

    return {
      id: String(doc._id),
      name: doc.name,
      type: doc.type,
      amount: doc.amount,
      amountType: doc.amountType,
      currency: doc.currency,
      frequency: doc.frequency,
      customIntervalDays: doc.customIntervalDays,
      dueDay: doc.dueDay,
      dueDate: doc.dueDate ? doc.dueDate.toISOString() : null,
      reminderDaysBefore: doc.reminderDaysBefore ?? [],
      accountId: doc.accountId,
      accountName: doc.accountId ? (accountMap.get(doc.accountId) ?? null) : null,
      categoryId: doc.categoryId,
      categoryName: doc.categoryId ? (categoryMap.get(doc.categoryId) ?? null) : null,
      autoPay: doc.autoPay,
      status: doc.status,
      startDate: doc.startDate.toISOString(),
      endDate: doc.endDate ? doc.endDate.toISOString() : null,
      provider: doc.provider ?? '',
      notes: doc.notes ?? '',
      url: doc.url ?? '',
      priceHistory: mapPriceHistory(doc.priceHistory ?? []),
      monthlyEquivalentMinor: monthlyMinor,
      yearlyEquivalentMinor: yearlyMinor,
      nextDueDate: cycle.nextDueDate ? cycle.nextDueDate.toISOString() : null,
      daysUntilDue: cycle.daysUntilDue,
      currentCycleStatus: cycle.status,
      snoozedUntil: cycle.snoozedUntil ? cycle.snoozedUntil.toISOString() : null,
      recentPayments: payments.slice(0, 8).map(mapPaymentToDto),
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
    };
  }

  public async listBills(userId: string, query: BillsQueryInput): Promise<BillsListResponseDTO> {
    await connectToDatabase();
    const now = new Date();

    const [allUserBills, userDoc, accounts, categories] = await Promise.all([
      billRepository.findAllByUser(userId),
      UserModel.findOne({ _id: userId, deletedAt: null })
        .select({ currency: 1 })
        .lean<{ currency?: CurrencyCode } | null>()
        .exec(),
      AccountModel.find({ userId, deletedAt: null })
        .select({ _id: 1, name: 1 })
        .lean<Array<{ _id: unknown; name: string }>>()
        .exec(),
      CategoryModel.find({ userId, deletedAt: null })
        .select({ _id: 1, name: 1 })
        .lean<Array<{ _id: unknown; name: string }>>()
        .exec(),
    ]);

    const billIds = allUserBills.map((b) => String(b._id));
    const allPayments = await billPaymentRepository.findByBillIds(
      userId,
      billIds,
      addUtcDays(now, -365),
    );

    const paymentsByBill = new Map<string, BillPaymentDocument[]>();
    for (const payment of allPayments) {
      const list = paymentsByBill.get(payment.billId) ?? [];
      list.push(payment);
      paymentsByBill.set(payment.billId, list);
    }

    const accountMap = new Map(accounts.map((a) => [String(a._id), a.name]));
    const categoryMap = new Map(categories.map((c) => [String(c._id), c.name]));

    const hydratedAll = allUserBills.map((doc) =>
      this.hydrateBillDto(
        doc,
        paymentsByBill.get(String(doc._id)) ?? [],
        accountMap,
        categoryMap,
        now,
      ),
    );

    // Compute workspace summary across all active bills
    let activeCount = 0;
    let subscriptionCount = 0;
    let overdueCount = 0;
    let dueSoonCount = 0;
    let totalMonthlyBillsMinor = 0;
    let totalMonthlySubscriptionsMinor = 0;
    let totalYearlySubscriptionsMinor = 0;
    let upcoming30DaysMinor = 0;

    const dueTimeline: BillsListResponseDTO['dueTimeline'] = [];

    for (const bill of hydratedAll) {
      if (bill.status !== 'active') continue;
      activeCount += 1;
      totalMonthlyBillsMinor += bill.monthlyEquivalentMinor;

      if (bill.type === 'subscription') {
        subscriptionCount += 1;
        totalMonthlySubscriptionsMinor += bill.monthlyEquivalentMinor;
        totalYearlySubscriptionsMinor += bill.yearlyEquivalentMinor;
      }

      if (bill.nextDueDate && bill.daysUntilDue !== null) {
        if (bill.daysUntilDue < 0) {
          overdueCount += 1;
        }
        if (bill.daysUntilDue >= 0 && bill.daysUntilDue <= 7) {
          dueSoonCount += 1;
        }
        if (bill.daysUntilDue <= 30) {
          upcoming30DaysMinor += bill.amount;
          dueTimeline.push({
            billId: bill.id,
            name: bill.name,
            provider: bill.provider,
            type: bill.type,
            amount: bill.amount,
            currency: bill.currency,
            dueDate: bill.nextDueDate,
            daysUntilDue: bill.daysUntilDue,
            status: bill.currentCycleStatus,
            autoPay: bill.autoPay,
          });
        }
      }
    }

    dueTimeline.sort((a, b) => a.daysUntilDue - b.daysUntilDue);

    // Apply user filters to list view
    const searchLower = query.search?.toLowerCase();
    const filtered = hydratedAll.filter((bill) => {
      if (query.type && bill.type !== query.type) return false;
      if (query.status && bill.status !== query.status) return false;
      if (query.frequency && bill.frequency !== query.frequency) return false;
      if (query.dueFilter === 'overdue' && bill.currentCycleStatus !== 'overdue') return false;
      if (
        query.dueFilter === 'due_soon' &&
        (bill.daysUntilDue === null || bill.daysUntilDue < 0 || bill.daysUntilDue > 7)
      ) {
        return false;
      }
      if (query.dueFilter === 'subscriptions' && bill.type !== 'subscription') return false;
      if (searchLower) {
        const hay =
          `${bill.name} ${bill.provider} ${bill.notes} ${bill.categoryName ?? ''}`.toLowerCase();
        if (!hay.includes(searchLower)) return false;
      }
      return true;
    });

    const dir = query.sortOrder === 'desc' ? -1 : 1;
    filtered.sort((a, b) => {
      switch (query.sortBy) {
        case 'amount':
          return (a.amount - b.amount) * dir;
        case 'name':
          return a.name.localeCompare(b.name) * dir;
        case 'createdAt':
          return (Date.parse(a.createdAt) - Date.parse(b.createdAt)) * dir;
        case 'nextDue':
        default: {
          const aDue = a.nextDueDate ? Date.parse(a.nextDueDate) : Number.MAX_SAFE_INTEGER;
          const bDue = b.nextDueDate ? Date.parse(b.nextDueDate) : Number.MAX_SAFE_INTEGER;
          return (aDue - bDue) * dir;
        }
      }
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const offset = (query.page - 1) * query.limit;
    const items = filtered.slice(offset, offset + query.limit);

    const summary: BillsSummaryDTO = {
      currency: userDoc?.currency ?? DEFAULT_CURRENCY,
      activeCount,
      subscriptionCount,
      overdueCount,
      dueSoonCount,
      totalMonthlyBillsMinor,
      totalMonthlySubscriptionsMinor,
      totalYearlySubscriptionsMinor,
      upcoming30DaysMinor,
    };

    return {
      items,
      summary,
      dueTimeline: dueTimeline.slice(0, 14),
      total,
      page: query.page,
      limit: query.limit,
      totalPages,
    };
  }

  public async getBillById(userId: string, billId: string): Promise<BillDTO> {
    await connectToDatabase();
    const doc = await billRepository.findById(userId, billId);
    if (!doc) {
      throw new NotFoundError('Bill');
    }

    const [payments, account, category] = await Promise.all([
      billPaymentRepository.findByBillIds(userId, [billId]),
      doc.accountId
        ? AccountModel.findOne({ _id: doc.accountId, userId, deletedAt: null })
            .select({ _id: 1, name: 1 })
            .lean<{ _id: unknown; name: string } | null>()
            .exec()
        : Promise.resolve(null),
      doc.categoryId
        ? CategoryModel.findOne({ _id: doc.categoryId, userId, deletedAt: null })
            .select({ _id: 1, name: 1 })
            .lean<{ _id: unknown; name: string } | null>()
            .exec()
        : Promise.resolve(null),
    ]);

    const accountMap = new Map<string, string>();
    if (account) accountMap.set(String(account._id), account.name);
    const categoryMap = new Map<string, string>();
    if (category) categoryMap.set(String(category._id), category.name);

    return this.hydrateBillDto(doc, payments, accountMap, categoryMap, new Date());
  }

  public async createBill(userId: string, input: CreateBillInput): Promise<BillDTO> {
    await connectToDatabase();
    await this.verifyAccountAndCategoryOwnership(userId, input.accountId, input.categoryId);

    const dueDateParsed = input.dueDate ? toUtcDayStart(input.dueDate) : null;
    const startDateParsed = input.startDate
      ? toUtcDayStart(input.startDate)
      : (dueDateParsed ?? toUtcDayStart(new Date()));
    const endDateParsed = input.endDate ? toUtcDayStart(input.endDate) : null;

    if (endDateParsed && endDateParsed < startDateParsed) {
      throw new ValidationError('End date cannot be earlier than start date');
    }

    const resolvedDueDay =
      input.dueDay ?? (dueDateParsed ? dueDateParsed.getUTCDate() : startDateParsed.getUTCDate());

    const created = await billRepository.create(userId, {
      name: input.name,
      normalizedName: normalizeMerchantKey(input.name),
      type: input.type,
      amount: input.amount,
      amountType: input.amountType,
      currency: input.currency,
      frequency: input.frequency,
      customIntervalDays: input.frequency === 'custom' ? (input.customIntervalDays ?? 30) : null,
      dueDay: resolvedDueDay,
      dueDate: dueDateParsed,
      reminderDaysBefore: dedupeReminderDays(input.reminderDaysBefore),
      accountId: input.accountId ?? null,
      categoryId: input.categoryId ?? null,
      autoPay: input.autoPay,
      status: input.status,
      startDate: startDateParsed,
      endDate: endDateParsed,
      provider: input.provider ?? '',
      notes: input.notes ?? '',
      url: input.url ?? '',
      priceHistory: [],
      dueDateOverrides: [],
    });

    await this.invalidateFinanceCaches(userId);
    return this.getBillById(userId, String(created._id));
  }

  public async updateBill(
    userId: string,
    billId: string,
    input: UpdateBillInput,
  ): Promise<BillDTO> {
    await connectToDatabase();

    if (input.restore) {
      const restored = await billRepository.restoreById(userId, billId);
      if (!restored) {
        throw new NotFoundError('Bill');
      }
      await this.invalidateFinanceCaches(userId);
      return this.getBillById(userId, billId);
    }

    const existing = await billRepository.findById(userId, billId);
    if (!existing) {
      throw new NotFoundError('Bill');
    }

    if (input.accountId !== undefined || input.categoryId !== undefined) {
      await this.verifyAccountAndCategoryOwnership(
        userId,
        input.accountId === undefined ? existing.accountId : input.accountId,
        input.categoryId === undefined ? existing.categoryId : input.categoryId,
      );
    }

    const nextStart = input.startDate ? toUtcDayStart(input.startDate) : existing.startDate;
    const nextEnd =
      input.endDate !== undefined
        ? input.endDate
          ? toUtcDayStart(input.endDate)
          : null
        : existing.endDate;

    if (nextEnd && nextEnd < nextStart) {
      throw new ValidationError('End date cannot be earlier than start date');
    }

    const setPayload: Record<string, unknown> = {};
    if (input.name !== undefined) {
      setPayload.name = input.name;
      setPayload.normalizedName = normalizeMerchantKey(input.name);
    }
    if (input.type !== undefined) setPayload.type = input.type;
    if (input.amountType !== undefined) setPayload.amountType = input.amountType;
    if (input.currency !== undefined) setPayload.currency = input.currency;
    if (input.frequency !== undefined) {
      setPayload.frequency = input.frequency;
      if (input.frequency !== 'custom') {
        setPayload.customIntervalDays = null;
      }
    }
    if (input.customIntervalDays !== undefined) {
      setPayload.customIntervalDays = input.customIntervalDays;
    }
    if (input.dueDay !== undefined) setPayload.dueDay = input.dueDay;
    if (input.dueDate !== undefined) {
      setPayload.dueDate = input.dueDate ? toUtcDayStart(input.dueDate) : null;
    }
    if (input.reminderDaysBefore !== undefined) {
      setPayload.reminderDaysBefore = dedupeReminderDays(input.reminderDaysBefore);
    }
    if (input.accountId !== undefined) setPayload.accountId = input.accountId;
    if (input.categoryId !== undefined) setPayload.categoryId = input.categoryId;
    if (input.autoPay !== undefined) setPayload.autoPay = input.autoPay;
    if (input.status !== undefined) setPayload.status = input.status;
    if (input.startDate !== undefined) setPayload.startDate = nextStart;
    if (input.endDate !== undefined) setPayload.endDate = nextEnd;
    if (input.provider !== undefined) setPayload.provider = input.provider;
    if (input.notes !== undefined) setPayload.notes = input.notes;
    if (input.url !== undefined) setPayload.url = input.url;

    // Record price change history automatically whenever amount changes
    let priceChanged = false;
    if (input.amount !== undefined && input.amount !== existing.amount) {
      priceChanged = true;
      setPayload.amount = input.amount;
      const history = [...(existing.priceHistory ?? [])];
      history.push({
        previousAmount: existing.amount,
        newAmount: input.amount,
        changedAt: new Date(),
        note: input.priceChangeNote ?? '',
      });
      setPayload.priceHistory = history.slice(-BILL_LIMITS.MAX_PRICE_HISTORY_ENTRIES);
    }

    await BillModel.updateOne(
      { _id: billId, userId, deletedAt: null },
      { $set: setPayload },
    ).exec();

    if (priceChanged && input.amount !== undefined && input.amount > existing.amount) {
      const diffMinor = input.amount - existing.amount;
      await NotificationService.notify(userId, {
        type: 'bill_due',
        severity: 'warning',
        title: `Price increase logged: ${input.name ?? existing.name}`,
        body: `${input.name ?? existing.name} increased by ${formatMoney(diffMinor, { currency: input.currency ?? existing.currency })} to ${formatMoney(input.amount, { currency: input.currency ?? existing.currency })}.`,
        link: ROUTES.BILLS,
        dedupeKey: `bill-price-change:${billId}:${input.amount}:${toUtcDateKey(new Date())}`,
        metadata: { billId, previousAmount: existing.amount, newAmount: input.amount },
      }).catch((err) => logger.warn('Bill price change notification failed', { billId, err }));
    }

    await this.invalidateFinanceCaches(userId);
    return this.getBillById(userId, billId);
  }

  public async deleteBill(userId: string, billId: string): Promise<void> {
    await connectToDatabase();
    const deleted = await billRepository.softDeleteById(userId, billId);
    if (!deleted) {
      throw new NotFoundError('Bill');
    }
    await BillPaymentModel.updateMany(
      { userId, billId, deletedAt: null },
      { $set: { deletedAt: new Date() } },
    ).exec();
    await this.invalidateFinanceCaches(userId);
  }

  /**
   * Marks a bill cycle as paid inside a MongoDB ACID transaction:
   * 1. Verifies the bill, account, and category belong to userId and cycle isn't already paid.
   * 2. Creates a matching Expense record linked to the bill payment.
   * 3. Atomically decrements Account.currentBalance.
   * 4. Upserts the BillPayment record as `paid`.
   */
  public async payBill(
    userId: string,
    billId: string,
    input: PayBillInput,
  ): Promise<{ bill: BillDTO; payment: BillPaymentDTO; expenseId: string }> {
    await connectToDatabase();
    const bill = await billRepository.findById(userId, billId);
    if (!bill) {
      throw new NotFoundError('Bill');
    }

    const existingPayments = await billPaymentRepository.findByBillIds(userId, [billId]);
    const nextCycle = resolveNextBillCycle(
      {
        frequency: bill.frequency,
        customIntervalDays: bill.customIntervalDays,
        dueDay: bill.dueDay,
        dueDate: bill.dueDate,
        startDate: bill.startDate,
        endDate: bill.endDate,
        dueDateOverrides: bill.dueDateOverrides,
      },
      existingPayments.map((p) => ({
        dueDateKey: p.dueDateKey,
        status: p.status,
        snoozedUntil: p.snoozedUntil,
      })),
    );

    const targetDueDate = input.dueDate
      ? toUtcDayStart(input.dueDate)
      : (nextCycle.nextDueDate ?? toUtcDayStart(new Date()));
    const dueDateKey = input.dueDate
      ? toUtcDateKey(targetDueDate)
      : (nextCycle.originalDueDateKey ?? toUtcDateKey(targetDueDate));
    const paidDate = input.paidDate ? new Date(input.paidDate) : new Date();
    const paidAmount = input.amount ?? bill.amount;

    // Resolve accountId (explicit -> bill default -> user's default/first active account)
    let accountId = input.accountId ?? bill.accountId;
    if (!accountId) {
      const defaultAccount = await AccountModel.findOne({
        userId,
        deletedAt: null,
        isArchived: false,
      })
        .sort({ isDefault: -1, sortOrder: 1 })
        .lean<AccountDocument | null>()
        .exec();
      accountId = defaultAccount ? String(defaultAccount._id) : null;
    }
    if (!accountId) {
      throw new ValidationError('Select or create an account before paying this bill');
    }

    // Resolve categoryId (explicit -> bill default -> user's first expense category)
    let categoryId = input.categoryId ?? bill.categoryId;
    if (!categoryId) {
      const defaultCategory = await CategoryModel.findOne({
        userId,
        type: 'expense',
        deletedAt: null,
        isArchived: false,
      })
        .sort({ isDefault: -1, createdAt: 1 })
        .lean<CategoryDocument | null>()
        .exec();
      categoryId = defaultCategory ? String(defaultCategory._id) : null;
    }
    if (!categoryId) {
      throw new ValidationError('Select or create an expense category before paying this bill');
    }

    await this.verifyAccountAndCategoryOwnership(userId, accountId, categoryId);

    const result = await withTransaction(async (session) => {
      const existingCycle = await billPaymentRepository.findByBillAndCycle(
        userId,
        billId,
        dueDateKey,
        session,
      );
      if (existingCycle?.status === 'paid') {
        throw new ConflictError('This bill cycle has already been marked as paid');
      }

      const merchantName = bill.provider.trim() || bill.name;
      const [createdExpense] = await ExpenseModel.create(
        [
          {
            userId,
            accountId,
            categoryId,
            subCategoryId: null,
            amount: paidAmount,
            currency: bill.currency,
            date: paidDate,
            merchant: merchantName,
            normalizedMerchant: normalizeMerchantKey(merchantName),
            notes: input.notes?.trim() || `Bill payment: ${bill.name} (${dueDateKey})`,
            tags: [bill.type, 'bill-payment'],
            paymentMethod: bill.type === 'credit_card' ? 'card' : 'netbanking',
            attachments: [],
            isRecurring: false,
            recurrenceRule: null,
            recurrenceParentId: null,
            recurrenceOccurrenceKey: null,
            isSplit: false,
            groupExpenseId: null,
            deletedAt: null,
          },
        ],
        { session },
      );

      const updatedAccount = await AccountModel.findOneAndUpdate(
        { _id: accountId, userId, deletedAt: null },
        { $inc: { currentBalance: -paidAmount } },
        { new: true, session },
      )
        .lean<AccountDocument | null>()
        .exec();

      if (!updatedAccount) {
        throw new NotFoundError('Account');
      }

      const paymentDoc = await billPaymentRepository.upsertCycleStatus(
        {
          userId,
          billId,
          dueDate: targetDueDate,
          dueDateKey,
          amount: paidAmount,
          currency: bill.currency,
          status: 'paid',
          paidDate,
          expenseId: String(createdExpense._id),
          snoozedUntil: null,
          notes: input.notes?.trim() || '',
        },
        session,
      );

      return {
        expenseId: String(createdExpense._id),
        payment: mapPaymentToDto(paymentDoc),
      };
    });

    await this.invalidateFinanceCaches(userId, paidDate);

    const updatedBill = await this.getBillById(userId, billId);
    return {
      bill: updatedBill,
      payment: result.payment,
      expenseId: result.expenseId,
    };
  }

  /**
   * Skips a single cycle or snoozes the due date by 1–30 days without modifying the base schedule.
   */
  public async skipOrSnoozeBill(
    userId: string,
    billId: string,
    input: SkipOrSnoozeBillInput,
  ): Promise<{ bill: BillDTO; payment: BillPaymentDTO }> {
    await connectToDatabase();
    const bill = await billRepository.findById(userId, billId);
    if (!bill) {
      throw new NotFoundError('Bill');
    }

    const existingPayments = await billPaymentRepository.findByBillIds(userId, [billId]);
    const nextCycle = resolveNextBillCycle(
      {
        frequency: bill.frequency,
        customIntervalDays: bill.customIntervalDays,
        dueDay: bill.dueDay,
        dueDate: bill.dueDate,
        startDate: bill.startDate,
        endDate: bill.endDate,
        dueDateOverrides: bill.dueDateOverrides,
      },
      existingPayments.map((p) => ({
        dueDateKey: p.dueDateKey,
        status: p.status,
        snoozedUntil: p.snoozedUntil,
      })),
    );

    const targetDueDate = input.dueDate
      ? toUtcDayStart(input.dueDate)
      : (nextCycle.nextDueDate ?? toUtcDayStart(new Date()));
    const dueDateKey = input.dueDate
      ? toUtcDateKey(targetDueDate)
      : (nextCycle.originalDueDateKey ?? toUtcDateKey(targetDueDate));

    const existingCycle = await billPaymentRepository.findByBillAndCycle(
      userId,
      billId,
      dueDateKey,
    );
    if (existingCycle?.status === 'paid') {
      throw new ConflictError('Cannot skip or snooze a cycle that is already paid');
    }

    let status: BillPaymentStatus = 'skipped';
    let snoozedUntil: Date | null = null;

    if (input.action === 'snooze') {
      status = 'upcoming';
      snoozedUntil = input.snoozeUntil
        ? toUtcDayStart(input.snoozeUntil)
        : addUtcDays(targetDueDate, input.snoozeDays ?? 3);

      // Keep calendar override aligned when snoozed so it reflects immediately on the Financial Calendar
      const overrides = (bill.dueDateOverrides ?? []).filter(
        (ov) => ov.originalDueDateKey !== dueDateKey,
      );
      overrides.push({
        originalDueDateKey: dueDateKey,
        rescheduledDate: snoozedUntil,
        updatedAt: new Date(),
        note: input.notes?.trim() || 'Snoozed',
      });
      await BillModel.updateOne(
        { _id: billId, userId, deletedAt: null },
        { $set: { dueDateOverrides: overrides.slice(-24) } },
      ).exec();
    }

    const paymentDoc = await billPaymentRepository.upsertCycleStatus({
      userId,
      billId,
      dueDate: targetDueDate,
      dueDateKey,
      amount: bill.amount,
      currency: bill.currency,
      status,
      paidDate: null,
      expenseId: null,
      snoozedUntil,
      notes:
        input.notes?.trim() || (input.action === 'snooze' ? 'Snoozed due date' : 'Skipped cycle'),
    });

    await this.invalidateFinanceCaches(userId);
    const updatedBill = await this.getBillById(userId, billId);

    return {
      bill: updatedBill,
      payment: mapPaymentToDto(paymentDoc),
    };
  }

  /**
   * Detects recurring merchant subscriptions from recent expenses AND generates
   * unused-subscription optimization hints (deterministic + optional AI enrichment).
   */
  public async getInsights(userId: string, includeAi: boolean): Promise<BillsInsightsDTO> {
    await connectToDatabase();
    const now = new Date();
    const oneYearAgo = addUtcDays(now, -365);
    const sixMonthsAgo = addUtcDays(now, -180);

    const [bills, recentExpenses, categories, userDoc] = await Promise.all([
      billRepository.findAllByUser(userId),
      ExpenseModel.find({
        userId,
        deletedAt: null,
        date: { $gte: oneYearAgo },
      })
        .select({
          merchant: 1,
          normalizedMerchant: 1,
          amount: 1,
          currency: 1,
          date: 1,
          accountId: 1,
          categoryId: 1,
        })
        .limit(1500)
        .lean<
          Array<{
            merchant: string;
            normalizedMerchant: string;
            amount: number;
            currency: CurrencyCode;
            date: Date;
            accountId: string;
            categoryId: string;
          }>
        >()
        .exec(),
      CategoryModel.find({ userId, deletedAt: null })
        .select({ _id: 1, name: 1 })
        .lean<Array<{ _id: unknown; name: string }>>()
        .exec(),
      UserModel.findOne({ _id: userId, deletedAt: null })
        .select({ preferences: 1 })
        .lean<{ preferences?: { aiEnabled?: boolean } } | null>()
        .exec(),
    ]);

    const existingKeys = new Set<string>();
    for (const bill of bills) {
      if (bill.status === 'cancelled') continue;
      if (bill.normalizedName) existingKeys.add(bill.normalizedName);
      if (bill.provider) existingKeys.add(normalizeMerchantKey(bill.provider));
    }

    const suggestions = detectRecurringSubscriptionsFromExpenses(
      recentExpenses,
      existingKeys,
    ).slice(0, 8);

    const activeSubs = bills.filter(
      (b) => b.status === 'active' && (b.type === 'subscription' || b.type === 'other'),
    );
    const payments = await billPaymentRepository.findByBillIds(
      userId,
      activeSubs.map((b) => String(b._id)),
      sixMonthsAgo,
    );

    const categoryMap = new Map(categories.map((c) => [String(c._id), c.name]));

    const auditInputs: SubscriptionAuditInput[] = activeSubs.map((sub) => {
      const subId = String(sub._id);
      const subPayments = payments.filter((p) => p.billId === subId);
      const latestHistory =
        sub.priceHistory && sub.priceHistory.length > 0
          ? sub.priceHistory[sub.priceHistory.length - 1]
          : null;
      const latestDeltaPercent =
        latestHistory && latestHistory.previousAmount > 0
          ? ((latestHistory.newAmount - latestHistory.previousAmount) /
              latestHistory.previousAmount) *
            100
          : null;

      return {
        id: subId,
        name: sub.name,
        provider: sub.provider,
        type: sub.type,
        amount: sub.amount,
        currency: sub.currency,
        frequency: sub.frequency,
        customIntervalDays: sub.customIntervalDays,
        autoPay: sub.autoPay,
        priceHistoryCount: sub.priceHistory?.length ?? 0,
        latestPriceDeltaPercent: latestDeltaPercent,
        categoryName: sub.categoryId ? (categoryMap.get(sub.categoryId) ?? null) : null,
        paidCountLast180Days: subPayments.filter((p) => p.status === 'paid').length,
        skippedCountLast180Days: subPayments.filter((p) => p.status === 'skipped').length,
      };
    });

    let unusedHints: UnusedSubscriptionHintDTO[] = buildDeterministicUnusedHints(auditInputs);
    let aiProvider: string | null = null;

    const aiAllowed =
      includeAi && userDoc?.preferences?.aiEnabled !== false && activeSubs.length > 0;
    if (aiAllowed) {
      try {
        const sanitizedPayload = auditInputs.map((item) => {
          const { monthlyMinor, yearlyMinor } = normalizeBillCadenceCost(
            item.amount,
            item.frequency,
            item.customIntervalDays,
          );
          return {
            billId: item.id,
            name: stripPiiForAi(item.name),
            provider: stripPiiForAi(item.provider),
            frequency: item.frequency,
            monthlyCost: formatMoney(monthlyMinor, { currency: item.currency }),
            yearlyCost: formatMoney(yearlyMinor, { currency: item.currency }),
            autoPay: item.autoPay,
            category: item.categoryName ?? 'Uncategorized',
            paidLast6Months: item.paidCountLast180Days,
            skippedLast6Months: item.skippedCountLast180Days,
            latestPriceChangePercent: item.latestPriceDeltaPercent
              ? Number(item.latestPriceDeltaPercent.toFixed(1))
              : 0,
          };
        });

        const aiResult = await aiService.generateJSON({
          userId,
          useCache: true,
          schema: aiUnusedHintsResponseSchema,
          systemInstruction:
            'You are a personal finance subscription auditor. Analyze the provided subscriptions JSON and identify up to 4 potentially unused, overlapping, or cost-creeping subscriptions. Never invent dollar or rupee figures that are not in the input. Keep each reason and suggestedAction concise, practical, and non-judgmental. Return valid JSON matching {"hints": [{"billId": string, "reason": string, "suggestedAction": string}]}.',
          userPrompt: `Audit these active recurring subscriptions and flag any candidates to review, downgrade, consolidate, or cancel:\n${JSON.stringify(sanitizedPayload)}`,
        });

        aiProvider = aiResult.provider;
        const subById = new Map(activeSubs.map((s) => [String(s._id), s]));
        const aiHints: UnusedSubscriptionHintDTO[] = [];

        for (const rawHint of aiResult.data.hints) {
          const sub = subById.get(rawHint.billId);
          if (!sub) continue;
          const { monthlyMinor, yearlyMinor } = normalizeBillCadenceCost(
            sub.amount,
            sub.frequency,
            sub.customIntervalDays,
          );
          aiHints.push({
            billId: String(sub._id),
            name: sub.name,
            provider: sub.provider,
            monthlyMinor,
            yearlyMinor,
            currency: sub.currency,
            reason: rawHint.reason,
            suggestedAction: rawHint.suggestedAction,
            source: 'ai',
          });
        }

        if (aiHints.length > 0) {
          unusedHints = aiHints;
        }
      } catch (error) {
        logger.warn('AI unused subscription audit failed; falling back to deterministic hints', {
          userId,
          error,
        });
      }
    }

    return {
      suggestions,
      unusedHints,
      aiProvider,
      disclaimer: 'Educational information, not financial advice.',
    };
  }

  /**
   * Builds the unified Financial Calendar across Bills, Subscriptions, EMIs, Credit Card due dates,
   * Loan due dates, Recurring Salary/Income days, and active Investment SIPs.
   */
  public async getCalendar(
    userId: string,
    query: CalendarQueryInput,
  ): Promise<CalendarResponseDTO> {
    await connectToDatabase();
    const rangeStart = toUtcDayStart(query.from);
    const rangeEnd = toUtcDayStart(query.to);

    if (rangeEnd < rangeStart) {
      throw new ValidationError('Calendar "to" date must be on or after "from" date');
    }
    if (diffUtcDays(rangeEnd, rangeStart) > BILL_LIMITS.MAX_CALENDAR_SPAN_DAYS) {
      throw new ValidationError(
        `Calendar range cannot exceed ${BILL_LIMITS.MAX_CALENDAR_SPAN_DAYS} days`,
      );
    }

    const kindFilter = query.kinds ? new Set<CalendarEventKind>(query.kinds) : null;
    const includeKind = (kind: CalendarEventKind) => !kindFilter || kindFilter.has(kind);
    const today = toUtcDayStart(new Date());

    const [bills, accounts, categories, loans, holdings, recurringIncomes, userDoc] =
      await Promise.all([
        billRepository.findAllByUser(userId, { status: 'active' }),
        AccountModel.find({ userId, deletedAt: null, isArchived: false })
          .lean<AccountDocument[]>()
          .exec(),
        CategoryModel.find({ userId, deletedAt: null })
          .select({ _id: 1, name: 1 })
          .lean<Array<{ _id: unknown; name: string }>>()
          .exec(),
        LoanModel.find({
          userId,
          deletedAt: null,
          status: { $in: ['active', 'partial', 'overdue'] },
        })
          .lean<LoanDocument[]>()
          .exec(),
        HoldingModel.find({
          userId,
          deletedAt: null,
          'sip.active': true,
        })
          .lean<HoldingDocument[]>()
          .exec(),
        IncomeModel.find({
          userId,
          deletedAt: null,
          isRecurring: true,
        })
          .lean<IncomeDocument[]>()
          .exec(),
        UserModel.findOne({ _id: userId, deletedAt: null })
          .select({ currency: 1 })
          .lean<{ currency?: CurrencyCode } | null>()
          .exec(),
      ]);

    const billPayments = await billPaymentRepository.findByBillIds(
      userId,
      bills.map((b) => String(b._id)),
      addUtcDays(rangeStart, -45),
    );
    const paymentByKey = new Map(billPayments.map((p) => [`${p.billId}:${p.dueDateKey}`, p]));
    const accountMap = new Map(accounts.map((a) => [String(a._id), a.name]));
    const categoryMap = new Map(categories.map((c) => [String(c._id), c.name]));

    const events: CalendarEventDTO[] = [];

    // 1. Bills, Subscriptions, EMIs & Credit Card bills from BillModel
    for (const bill of bills) {
      const billId = String(bill._id);
      const kind: CalendarEventKind =
        bill.type === 'subscription'
          ? 'subscription'
          : bill.type === 'emi'
            ? 'emi'
            : bill.type === 'credit_card'
              ? 'credit_card'
              : 'bill';

      if (!includeKind(kind)) continue;

      const occurrences = generateBillOccurrencesInRange(
        {
          frequency: bill.frequency,
          customIntervalDays: bill.customIntervalDays,
          dueDay: bill.dueDay,
          dueDate: bill.dueDate,
          startDate: bill.startDate,
          endDate: bill.endDate,
          dueDateOverrides: bill.dueDateOverrides,
        },
        rangeStart,
        rangeEnd,
      );

      for (const occ of occurrences) {
        const payment = paymentByKey.get(`${billId}:${occ.originalDueDateKey}`);
        const dateKey = toUtcDateKey(occ.effectiveDate);
        const daysDiff = diffUtcDays(occ.effectiveDate, today);

        let status: CalendarEventDTO['status'] = daysDiff < 0 ? 'overdue' : 'upcoming';
        if (payment?.status === 'paid') status = 'paid';
        else if (payment?.status === 'skipped') status = 'skipped';

        events.push({
          id: `bill:${billId}:${occ.originalDueDateKey}`,
          sourceId: billId,
          kind,
          title: bill.name,
          subtitle: bill.provider || (bill.autoPay ? 'Auto-pay enabled' : 'Manual payment'),
          date: dateKey,
          originalDate: occ.originalDueDateKey,
          amountMinor: payment?.amount ?? bill.amount,
          currency: bill.currency,
          direction: 'outflow',
          status,
          autoPay: bill.autoPay,
          draggable: status !== 'paid' && status !== 'skipped',
          isRescheduled: occ.isRescheduled,
          link: ROUTES.BILLS,
          metadata: {
            billId,
            billType: bill.type,
            accountId: bill.accountId,
            accountName: bill.accountId ? (accountMap.get(bill.accountId) ?? null) : null,
            categoryName: bill.categoryId ? (categoryMap.get(bill.categoryId) ?? null) : null,
            provider: bill.provider,
            url: bill.url,
            notes: bill.notes,
          },
        });
      }
    }

    // 2. Credit Card Due Dates directly from Credit Card Accounts
    if (includeKind('credit_card')) {
      for (const acc of accounts) {
        if (acc.type !== 'credit_card' || !acc.dueDay) continue;
        const dates = generateMonthlyDayOccurrences(acc.dueDay, rangeStart, rangeEnd);
        const amountDue = acc.currentBalance < 0 ? Math.abs(acc.currentBalance) : 0;

        for (const dt of dates) {
          const dateKey = toUtcDateKey(dt);
          events.push({
            id: `cc:${String(acc._id)}:${dateKey}`,
            sourceId: String(acc._id),
            kind: 'credit_card',
            title: `${acc.name} Due`,
            subtitle: acc.bankName
              ? `${acc.bankName}${acc.last4 ? ` ••${acc.last4}` : ''}`
              : 'Credit card payment due',
            date: dateKey,
            originalDate: dateKey,
            amountMinor: amountDue,
            currency: acc.currency,
            direction: 'outflow',
            status: diffUtcDays(dt, today) < 0 && amountDue > 0 ? 'overdue' : 'scheduled',
            autoPay: false,
            draggable: false,
            isRescheduled: false,
            link: `${ROUTES.ACCOUNTS}/${String(acc._id)}`,
            metadata: {
              accountId: String(acc._id),
              accountName: acc.name,
            },
          });
        }
      }
    }

    // 3. Loan Due Dates & Loan EMIs
    if (includeKind('loan_due') || includeKind('emi')) {
      for (const loan of loans) {
        const loanId = String(loan._id);
        const direction: 'inflow' | 'outflow' = loan.direction === 'lent' ? 'inflow' : 'outflow';

        if (loan.emi && loan.emi.amount > 0 && includeKind('emi')) {
          const emiDay = loan.startDate.getUTCDate();
          const emiDates = generateMonthlyDayOccurrences(
            emiDay,
            rangeStart,
            rangeEnd,
            loan.startDate,
          );
          for (const dt of emiDates) {
            if (loan.dueDate && dt > toUtcDayStart(loan.dueDate)) continue;
            const dateKey = toUtcDateKey(dt);
            events.push({
              id: `loan-emi:${loanId}:${dateKey}`,
              sourceId: loanId,
              kind: 'emi',
              title: `EMI · ${loan.counterparty.name}`,
              subtitle: loan.direction === 'lent' ? 'Receivable installment' : 'Payable EMI',
              date: dateKey,
              originalDate: dateKey,
              amountMinor: loan.emi.amount,
              currency: loan.currency,
              direction,
              status: diffUtcDays(dt, today) < 0 ? 'overdue' : 'scheduled',
              autoPay: false,
              draggable: false,
              isRescheduled: false,
              link: `${ROUTES.LOANS}/${loanId}`,
              metadata: {
                loanId,
                notes: loan.notes,
              },
            });
          }
        } else if (loan.dueDate && includeKind('loan_due')) {
          const dueDay = toUtcDayStart(loan.dueDate);
          if (dueDay >= rangeStart && dueDay <= rangeEnd) {
            const dateKey = toUtcDateKey(dueDay);
            events.push({
              id: `loan-due:${loanId}:${dateKey}`,
              sourceId: loanId,
              kind: 'loan_due',
              title: `Loan Due · ${loan.counterparty.name}`,
              subtitle: loan.direction === 'lent' ? 'Expected repayment' : 'Repayment due',
              date: dateKey,
              originalDate: dateKey,
              amountMinor: loan.principal,
              currency: loan.currency,
              direction,
              status:
                loan.status === 'overdue' || diffUtcDays(dueDay, today) < 0
                  ? 'overdue'
                  : 'upcoming',
              autoPay: false,
              draggable: false,
              isRescheduled: false,
              link: `${ROUTES.LOANS}/${loanId}`,
              metadata: {
                loanId,
                notes: loan.notes,
              },
            });
          }
        }
      }
    }

    // 4. Salary & Recurring Income Days
    if (includeKind('salary')) {
      for (const inc of recurringIncomes) {
        const incId = String(inc._id);
        const anchor = inc.recurrenceRule?.startDate ?? inc.date;
        const dates = generateMonthlyDayOccurrences(
          anchor.getUTCDate(),
          rangeStart,
          rangeEnd,
          anchor,
        );
        for (const dt of dates) {
          if (inc.recurrenceRule?.endDate && dt > toUtcDayStart(inc.recurrenceRule.endDate)) {
            continue;
          }
          const dateKey = toUtcDateKey(dt);
          events.push({
            id: `salary:${incId}:${dateKey}`,
            sourceId: incId,
            kind: 'salary',
            title: inc.title,
            subtitle: 'Expected recurring income',
            date: dateKey,
            originalDate: dateKey,
            amountMinor: inc.amount,
            currency: inc.currency,
            direction: 'inflow',
            status: 'scheduled',
            autoPay: true,
            draggable: false,
            isRescheduled: false,
            link: ROUTES.INCOME,
            metadata: {
              incomeId: incId,
              accountId: inc.accountId,
              accountName: accountMap.get(inc.accountId) ?? null,
              categoryName: categoryMap.get(inc.categoryId) ?? null,
              notes: inc.notes,
            },
          });
        }
      }
    }

    // 5. Investment SIPs
    if (includeKind('sip')) {
      for (const holding of holdings) {
        if (!holding.sip?.active) continue;
        const holdingId = String(holding._id);
        const sipDates = generateMonthlyDayOccurrences(
          holding.sip.dayOfMonth,
          rangeStart,
          rangeEnd,
        );
        for (const dt of sipDates) {
          const dateKey = toUtcDateKey(dt);
          events.push({
            id: `sip:${holdingId}:${dateKey}`,
            sourceId: holdingId,
            kind: 'sip',
            title: `SIP · ${holding.symbol}`,
            subtitle: holding.name,
            date: dateKey,
            originalDate: dateKey,
            amountMinor: holding.sip.amountMinor,
            currency: holding.currency,
            direction: 'outflow',
            status: 'scheduled',
            autoPay: Boolean(holding.sip.autoPostAccountId),
            draggable: false,
            isRescheduled: false,
            link: `${ROUTES.INVESTMENTS}/${holdingId}`,
            metadata: {
              holdingId,
              accountId: holding.sip.autoPostAccountId,
              accountName: holding.sip.autoPostAccountId
                ? (accountMap.get(holding.sip.autoPostAccountId) ?? null)
                : null,
            },
          });
        }
      }
    }

    events.sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
      return b.amountMinor - a.amountMinor;
    });

    let totalOutflowMinor = 0;
    let totalInflowMinor = 0;
    let overdueCount = 0;
    let billCount = 0;

    for (const ev of events) {
      if (ev.status === 'skipped') continue;
      if (ev.direction === 'inflow') totalInflowMinor += ev.amountMinor;
      else totalOutflowMinor += ev.amountMinor;
      if (ev.status === 'overdue') overdueCount += 1;
      if (ev.kind === 'bill' || ev.kind === 'subscription') billCount += 1;
    }

    return {
      from: toUtcDateKey(rangeStart),
      to: toUtcDateKey(rangeEnd),
      currency: userDoc?.currency ?? DEFAULT_CURRENCY,
      events,
      totals: {
        totalOutflowMinor,
        totalInflowMinor,
        netCashflowMinor: totalInflowMinor - totalOutflowMinor,
        overdueCount,
        billCount,
        eventCount: events.length,
      },
    };
  }

  /**
   * Reschedules a single bill occurrence on the calendar (drag-and-drop) without altering
   * the bill's recurring dueDay for future cycles.
   */
  public async rescheduleCalendarBill(
    userId: string,
    input: RescheduleCalendarEventInput,
  ): Promise<{ bill: BillDTO; originalDueDateKey: string; newDate: string }> {
    await connectToDatabase();
    const bill = await billRepository.findById(userId, input.billId);
    if (!bill) {
      throw new NotFoundError('Bill');
    }

    const originalDueDateKey = toUtcDateKey(toUtcDayStart(input.originalDueDate));
    const newDate = toUtcDayStart(input.newDueDate);
    const newDateKey = toUtcDateKey(newDate);

    const existingCycle = await billPaymentRepository.findByBillAndCycle(
      userId,
      input.billId,
      originalDueDateKey,
    );
    if (existingCycle?.status === 'paid') {
      throw new ConflictError('Cannot reschedule a bill cycle that is already paid');
    }

    const overrides = (bill.dueDateOverrides ?? []).filter(
      (ov) => ov.originalDueDateKey !== originalDueDateKey,
    );

    if (newDateKey !== originalDueDateKey) {
      overrides.push({
        originalDueDateKey,
        rescheduledDate: newDate,
        updatedAt: new Date(),
        note: input.notes?.trim() || 'Rescheduled via Financial Calendar',
      });
    }

    await BillModel.updateOne(
      { _id: input.billId, userId, deletedAt: null },
      { $set: { dueDateOverrides: overrides.slice(-24) } },
    ).exec();

    if (existingCycle) {
      await billPaymentRepository.upsertCycleStatus({
        userId,
        billId: input.billId,
        dueDate: newDate,
        dueDateKey: originalDueDateKey,
        amount: existingCycle.amount,
        currency: existingCycle.currency,
        status: diffUtcDays(newDate, new Date()) < 0 ? 'overdue' : 'upcoming',
        paidDate: null,
        expenseId: null,
        snoozedUntil: newDateKey !== originalDueDateKey ? newDate : null,
        notes: input.notes?.trim() || 'Rescheduled via Financial Calendar',
      });
    }

    await this.invalidateFinanceCaches(userId);
    const updatedBill = await this.getBillById(userId, input.billId);

    return {
      bill: updatedBill,
      originalDueDateKey,
      newDate: newDateKey,
    };
  }

  /**
   * Daily cron processor (`/api/cron/bills`):
   * - Evaluates active bills for upcoming reminder offsets (`reminderDaysBefore`) and overdue status
   * - Marks overdue `BillPayment` rows as `overdue`
   * - Dispatches deduplicated notifications exclusively via `NotificationService.notify()`
   */
  public async runBillsReminderCron(now: Date = new Date()): Promise<{
    billsScanned: number;
    remindersSent: number;
    overdueAlertsSent: number;
    errors: number;
  }> {
    await connectToDatabase();
    const today = toUtcDayStart(now);
    const activeBills = await billRepository.findActiveForCron(1000);

    let remindersSent = 0;
    let overdueAlertsSent = 0;
    let errors = 0;

    // Group bills by userId to batch payment lookups cleanly
    const billsByUser = new Map<string, BillDocument[]>();
    for (const bill of activeBills) {
      const list = billsByUser.get(bill.userId) ?? [];
      list.push(bill);
      billsByUser.set(bill.userId, list);
    }

    for (const [userId, userBills] of billsByUser.entries()) {
      const payments = await billPaymentRepository.findByBillIds(
        userId,
        userBills.map((b) => String(b._id)),
        addUtcDays(today, -60),
      );
      const paymentsByBill = new Map<string, BillPaymentDocument[]>();
      for (const p of payments) {
        const list = paymentsByBill.get(p.billId) ?? [];
        list.push(p);
        paymentsByBill.set(p.billId, list);
      }

      for (const bill of userBills) {
        try {
          const billId = String(bill._id);
          const billPayments = paymentsByBill.get(billId) ?? [];
          const cycle = resolveNextBillCycle(
            {
              frequency: bill.frequency,
              customIntervalDays: bill.customIntervalDays,
              dueDay: bill.dueDay,
              dueDate: bill.dueDate,
              startDate: bill.startDate,
              endDate: bill.endDate,
              dueDateOverrides: bill.dueDateOverrides,
            },
            billPayments.map((p) => ({
              dueDateKey: p.dueDateKey,
              status: p.status,
              snoozedUntil: p.snoozedUntil,
            })),
            today,
          );

          if (!cycle.nextDueDate || !cycle.originalDueDateKey || cycle.daysUntilDue === null) {
            continue;
          }

          // Persist overdue state on BillPayment when past due
          if (cycle.daysUntilDue < 0) {
            await billPaymentRepository.upsertCycleStatus({
              userId,
              billId,
              dueDate: cycle.nextDueDate,
              dueDateKey: cycle.originalDueDateKey,
              amount: bill.amount,
              currency: bill.currency,
              status: 'overdue',
              snoozedUntil: cycle.snoozedUntil,
            });
          }

          const match = matchReminderTrigger(cycle.daysUntilDue, bill.reminderDaysBefore ?? []);
          if (!match) continue;

          const formattedAmount = formatMoney(bill.amount, { currency: bill.currency });
          const dueLabel = toUtcDateKey(cycle.nextDueDate);

          if (match.trigger === 'overdue') {
            const overdueDays = Math.abs(match.daysOffset);
            const dispatched = await NotificationService.notify(userId, {
              type: 'bill_due',
              severity: 'critical',
              title: `Overdue bill: ${bill.name}`,
              body: `${bill.name} (${formattedAmount}) is ${overdueDays} day${overdueDays === 1 ? '' : 's'} past due (was due ${dueLabel}).`,
              link: ROUTES.BILLS,
              dedupeKey: `bill-overdue:${billId}:${cycle.originalDueDateKey}:${overdueDays}`,
              metadata: { billId, dueDateKey: cycle.originalDueDateKey, overdueDays },
            });
            if (!dispatched.deduplicated) overdueAlertsSent += 1;
          } else if (match.trigger === 'due_today') {
            const dispatched = await NotificationService.notify(userId, {
              type: 'bill_due',
              severity: 'warning',
              title: `Bill due today: ${bill.name}`,
              body: `${bill.name} (${formattedAmount}) is due today${bill.autoPay ? ' (Auto-pay enabled)' : ''}.`,
              link: ROUTES.BILLS,
              dedupeKey: `bill-due-today:${billId}:${cycle.originalDueDateKey}`,
              metadata: { billId, dueDateKey: cycle.originalDueDateKey },
            });
            if (!dispatched.deduplicated) remindersSent += 1;
          } else {
            const dispatched = await NotificationService.notify(userId, {
              type: 'bill_due',
              severity: match.daysOffset <= 1 ? 'warning' : 'info',
              title: `Upcoming bill: ${bill.name}`,
              body: `${bill.name} (${formattedAmount}) is due in ${match.daysOffset} day${match.daysOffset === 1 ? '' : 's'} on ${dueLabel}.`,
              link: ROUTES.BILLS,
              dedupeKey: `bill-reminder:${billId}:${cycle.originalDueDateKey}:${match.daysOffset}d`,
              metadata: {
                billId,
                dueDateKey: cycle.originalDueDateKey,
                daysBefore: match.daysOffset,
              },
            });
            if (!dispatched.deduplicated) remindersSent += 1;
          }
        } catch (err) {
          errors += 1;
          logger.error('Failed processing bill reminder in cron', {
            billId: String(bill._id),
            userId,
            err,
          });
        }
      }
    }

    return {
      billsScanned: activeBills.length,
      remindersSent,
      overdueAlertsSent,
      errors,
    };
  }
}

export const billsService = new BillsService();
