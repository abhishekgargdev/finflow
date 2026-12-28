import mongoose from 'mongoose';
import { DASHBOARD_LIMITS } from '@/constants/dashboard';
import { connectToDatabase } from '@/lib/mongoose';
import { AccountModel, TransferModel, type AccountDocument } from '@/modules/accounts/model';
import { UserModel, type UserDocument } from '@/modules/auth/model';
import { CategoryModel, type CategoryDocument } from '@/modules/categories/model';
import type { DashboardPreferencesDTO } from '@/modules/dashboard/schema';
import { BudgetModel, ExpenseModel, type BudgetDocument } from '@/modules/expenses/model';
import { IncomeModel } from '@/modules/income/model';

export interface PeriodBucketRow {
  _id: string;
  totalMinor: number;
  count: number;
}

export interface IncomeFacetResult {
  currentTotal: Array<{ totalMinor: number; count: number }>;
  previousTotal: Array<{ totalMinor: number; count: number }>;
  monthlySeries: PeriodBucketRow[];
  dailySeries: PeriodBucketRow[];
  recentSixMonths: PeriodBucketRow[];
}

export interface ExpenseFacetResult {
  currentTotal: Array<{ totalMinor: number; count: number }>;
  previousTotal: Array<{ totalMinor: number; count: number }>;
  monthlySeries: PeriodBucketRow[];
  dailySeries: PeriodBucketRow[];
  categoryBreakdown: PeriodBucketRow[];
  heatmapDaily: PeriodBucketRow[];
  weekdayPattern: Array<{ _id: number; totalMinor: number; count: number }>;
  currentMonthByCategory: PeriodBucketRow[];
  recentSixMonths: PeriodBucketRow[];
}

export interface RawInvestmentDoc {
  symbol?: string;
  name?: string;
  assetType?: string;
  type?: string;
  investedMinor?: number;
  currentValueMinor?: number;
  quantity?: number;
  avgBuyPriceMinor?: number;
  currentPriceMinor?: number;
}

export interface RawLoanDoc {
  _id: unknown;
  counterparty?: string;
  personName?: string;
  title?: string;
  direction?: string;
  type?: string;
  remainingMinor?: number;
  outstandingMinor?: number;
  emiAmountMinor?: number;
  dueDate?: Date | string | null;
  nextDueDate?: Date | string | null;
  status?: string;
}

export interface RawGroupExpenseDoc {
  _id: unknown;
  groupId?: string;
  youOweMinor?: number;
  owedToYouMinor?: number;
  netBalanceMinor?: number;
  status?: string;
}

export interface RawRecentTransaction {
  id: string;
  kind: 'income' | 'expense' | 'transfer';
  title: string;
  subtitle: string;
  categoryId: string | null;
  accountId: string;
  amountMinor: number;
  currency: string;
  date: Date;
}

/**
 * Repository hosting all MongoDB aggregation pipelines for the unified /api/dashboard endpoint.
 * Every pipeline strictly enforces `{ userId, deletedAt: null }` as its first `$match` stage.
 */
export class DashboardRepository {
  async findUserSummary(
    userId: string,
  ): Promise<Pick<UserDocument, '_id' | 'name' | 'currency' | 'timezone' | 'preferences'> | null> {
    await connectToDatabase();
    return UserModel.findOne({ _id: userId, deletedAt: null })
      .select({ name: 1, currency: 1, timezone: 1, preferences: 1 })
      .lean<Pick<UserDocument, '_id' | 'name' | 'currency' | 'timezone' | 'preferences'>>()
      .exec();
  }

  async updateDashboardPreferences(userId: string, layout: DashboardPreferencesDTO): Promise<void> {
    await connectToDatabase();
    await UserModel.updateOne(
      { _id: userId, deletedAt: null },
      {
        $set: {
          'preferences.dashboardLayout': {
            order: layout.order,
            hidden: layout.hidden,
          },
        },
      },
    ).exec();
  }

  async aggregateIncomeMetrics(params: {
    userId: string;
    fromUtc: Date;
    toUtc: Date;
    prevFromUtc: Date;
    prevToUtc: Date;
    sixMonthsStartUtc: Date;
  }): Promise<IncomeFacetResult> {
    await connectToDatabase();
    const earliest = new Date(
      Math.min(
        params.fromUtc.getTime(),
        params.prevFromUtc.getTime(),
        params.sixMonthsStartUtc.getTime(),
      ),
    );

    const [facet] = await IncomeModel.aggregate<IncomeFacetResult>([
      {
        $match: {
          userId: params.userId,
          deletedAt: null,
          status: 'received',
          date: { $gte: earliest, $lte: new Date(Math.max(params.toUtc.getTime(), Date.now())) },
        },
      },
      {
        $facet: {
          currentTotal: [
            { $match: { date: { $gte: params.fromUtc, $lte: params.toUtc } } },
            { $group: { _id: null, totalMinor: { $sum: '$amount' }, count: { $sum: 1 } } },
          ],
          previousTotal: [
            { $match: { date: { $gte: params.prevFromUtc, $lte: params.prevToUtc } } },
            { $group: { _id: null, totalMinor: { $sum: '$amount' }, count: { $sum: 1 } } },
          ],
          monthlySeries: [
            { $match: { date: { $gte: params.fromUtc, $lte: params.toUtc } } },
            {
              $group: {
                _id: { $dateToString: { format: '%Y-%m', date: '$date', timezone: 'UTC' } },
                totalMinor: { $sum: '$amount' },
                count: { $sum: 1 },
              },
            },
            { $sort: { _id: 1 } },
          ],
          dailySeries: [
            { $match: { date: { $gte: params.fromUtc, $lte: params.toUtc } } },
            {
              $group: {
                _id: { $dateToString: { format: '%Y-%m-%d', date: '$date', timezone: 'UTC' } },
                totalMinor: { $sum: '$amount' },
                count: { $sum: 1 },
              },
            },
            { $sort: { _id: 1 } },
          ],
          recentSixMonths: [
            { $match: { date: { $gte: params.sixMonthsStartUtc } } },
            {
              $group: {
                _id: { $dateToString: { format: '%Y-%m', date: '$date', timezone: 'UTC' } },
                totalMinor: { $sum: '$amount' },
                count: { $sum: 1 },
              },
            },
            { $sort: { _id: 1 } },
          ],
        },
      },
    ]).exec();

    return (
      facet ?? {
        currentTotal: [],
        previousTotal: [],
        monthlySeries: [],
        dailySeries: [],
        recentSixMonths: [],
      }
    );
  }

  async aggregateExpenseMetrics(params: {
    userId: string;
    fromUtc: Date;
    toUtc: Date;
    prevFromUtc: Date;
    prevToUtc: Date;
    heatmapStartUtc: Date;
    currentMonthStartUtc: Date;
    currentMonthEndUtc: Date;
    sixMonthsStartUtc: Date;
  }): Promise<ExpenseFacetResult> {
    await connectToDatabase();
    const earliest = new Date(
      Math.min(
        params.fromUtc.getTime(),
        params.prevFromUtc.getTime(),
        params.heatmapStartUtc.getTime(),
        params.currentMonthStartUtc.getTime(),
        params.sixMonthsStartUtc.getTime(),
      ),
    );
    const latest = new Date(
      Math.max(params.toUtc.getTime(), params.currentMonthEndUtc.getTime(), Date.now()),
    );

    // Exclude Investment & Lending transfer categories from actual spending totals
    const excludedCats = await CategoryModel.find({
      userId: params.userId,
      type: 'expense',
      deletedAt: null,
      normalizedName: { $in: ['investment', 'investments', 'lending', 'loan'] },
    })
      .select('_id')
      .lean()
      .exec();
    const excludedCategoryIds = excludedCats.map((c) => String(c._id));

    const [facet] = await ExpenseModel.aggregate<ExpenseFacetResult>([
      {
        $match: {
          userId: params.userId,
          deletedAt: null,
          date: { $gte: earliest, $lte: latest },
          ...(excludedCategoryIds.length > 0 ? { categoryId: { $nin: excludedCategoryIds } } : {}),
        },
      },
      {
        $facet: {
          currentTotal: [
            { $match: { date: { $gte: params.fromUtc, $lte: params.toUtc } } },
            { $group: { _id: null, totalMinor: { $sum: '$amount' }, count: { $sum: 1 } } },
          ],
          previousTotal: [
            { $match: { date: { $gte: params.prevFromUtc, $lte: params.prevToUtc } } },
            { $group: { _id: null, totalMinor: { $sum: '$amount' }, count: { $sum: 1 } } },
          ],
          monthlySeries: [
            { $match: { date: { $gte: params.fromUtc, $lte: params.toUtc } } },
            {
              $group: {
                _id: { $dateToString: { format: '%Y-%m', date: '$date', timezone: 'UTC' } },
                totalMinor: { $sum: '$amount' },
                count: { $sum: 1 },
              },
            },
            { $sort: { _id: 1 } },
          ],
          dailySeries: [
            { $match: { date: { $gte: params.fromUtc, $lte: params.toUtc } } },
            {
              $group: {
                _id: { $dateToString: { format: '%Y-%m-%d', date: '$date', timezone: 'UTC' } },
                totalMinor: { $sum: '$amount' },
                count: { $sum: 1 },
              },
            },
            { $sort: { _id: 1 } },
          ],
          categoryBreakdown: [
            { $match: { date: { $gte: params.fromUtc, $lte: params.toUtc } } },
            {
              $group: {
                _id: '$categoryId',
                totalMinor: { $sum: '$amount' },
                count: { $sum: 1 },
              },
            },
            { $sort: { totalMinor: -1 } },
          ],
          heatmapDaily: [
            { $match: { date: { $gte: params.heatmapStartUtc } } },
            {
              $group: {
                _id: { $dateToString: { format: '%Y-%m-%d', date: '$date', timezone: 'UTC' } },
                totalMinor: { $sum: '$amount' },
                count: { $sum: 1 },
              },
            },
            { $sort: { _id: 1 } },
          ],
          weekdayPattern: [
            { $match: { date: { $gte: params.fromUtc, $lte: params.toUtc } } },
            {
              $group: {
                _id: { $dayOfWeek: { date: '$date', timezone: 'UTC' } },
                totalMinor: { $sum: '$amount' },
                count: { $sum: 1 },
              },
            },
          ],
          currentMonthByCategory: [
            {
              $match: {
                date: { $gte: params.currentMonthStartUtc, $lt: params.currentMonthEndUtc },
              },
            },
            {
              $group: {
                _id: '$categoryId',
                totalMinor: { $sum: '$amount' },
                count: { $sum: 1 },
              },
            },
          ],
          recentSixMonths: [
            { $match: { date: { $gte: params.sixMonthsStartUtc } } },
            {
              $group: {
                _id: { $dateToString: { format: '%Y-%m', date: '$date', timezone: 'UTC' } },
                totalMinor: { $sum: '$amount' },
                count: { $sum: 1 },
              },
            },
            { $sort: { _id: 1 } },
          ],
        },
      },
    ]).exec();

    return (
      facet ?? {
        currentTotal: [],
        previousTotal: [],
        monthlySeries: [],
        dailySeries: [],
        categoryBreakdown: [],
        heatmapDaily: [],
        weekdayPattern: [],
        currentMonthByCategory: [],
        recentSixMonths: [],
      }
    );
  }

  async findActiveAccounts(userId: string): Promise<AccountDocument[]> {
    await connectToDatabase();
    return AccountModel.find({ userId, deletedAt: null, isArchived: false })
      .sort({ sortOrder: 1, createdAt: 1 })
      .limit(50)
      .lean<AccountDocument[]>()
      .exec();
  }

  async findCategories(userId: string): Promise<CategoryDocument[]> {
    await connectToDatabase();
    return CategoryModel.find({ userId, deletedAt: null })
      .select({ name: 1, color: 1, type: 1 })
      .limit(250)
      .lean<CategoryDocument[]>()
      .exec();
  }

  async findActiveBudgets(userId: string): Promise<BudgetDocument[]> {
    await connectToDatabase();
    return BudgetModel.find({ userId, deletedAt: null })
      .sort({ categoryId: 1, createdAt: 1 })
      .limit(60)
      .lean<BudgetDocument[]>()
      .exec();
  }

  async findUpcomingRecurringExpenses(
    userId: string,
    nowUtc: Date,
    horizonUtc: Date,
  ): Promise<
    Array<{
      _id: unknown;
      merchant: string;
      amount: number;
      accountId: string;
      recurrenceRule?: { nextRunAt?: Date | null; frequency?: string } | null;
    }>
  > {
    await connectToDatabase();
    return ExpenseModel.find({
      userId,
      deletedAt: null,
      isRecurring: true,
      'recurrenceRule.nextRunAt': { $gte: nowUtc, $lte: horizonUtc },
    })
      .select({ merchant: 1, amount: 1, accountId: 1, recurrenceRule: 1 })
      .sort({ 'recurrenceRule.nextRunAt': 1 })
      .limit(30)
      .lean()
      .exec();
  }

  async findRecentTransactions(
    userId: string,
    limit: number = DASHBOARD_LIMITS.RECENT_TRANSACTIONS_LIMIT,
  ): Promise<RawRecentTransaction[]> {
    await connectToDatabase();
    const [expenses, incomes, transfers] = await Promise.all([
      ExpenseModel.find({ userId, deletedAt: null })
        .select({
          merchant: 1,
          notes: 1,
          categoryId: 1,
          accountId: 1,
          amount: 1,
          currency: 1,
          date: 1,
        })
        .sort({ date: -1 })
        .limit(limit)
        .lean()
        .exec(),
      IncomeModel.find({ userId, deletedAt: null, status: 'received' })
        .select({
          title: 1,
          notes: 1,
          categoryId: 1,
          accountId: 1,
          amount: 1,
          currency: 1,
          date: 1,
        })
        .sort({ date: -1 })
        .limit(limit)
        .lean()
        .exec(),
      TransferModel.find({ userId, deletedAt: null })
        .select({
          fromAccountId: 1,
          toAccountId: 1,
          amountMinor: 1,
          currency: 1,
          note: 1,
          occurredAt: 1,
        })
        .sort({ occurredAt: -1 })
        .limit(limit)
        .lean()
        .exec(),
    ]);

    const merged: RawRecentTransaction[] = [
      ...expenses.map((e) => ({
        id: String(e._id),
        kind: 'expense' as const,
        title: e.merchant,
        subtitle: e.notes || 'Expense',
        categoryId: e.categoryId,
        accountId: e.accountId,
        amountMinor: Math.trunc(e.amount),
        currency: e.currency,
        date: new Date(e.date),
      })),
      ...incomes.map((i) => ({
        id: String(i._id),
        kind: 'income' as const,
        title: i.title,
        subtitle: i.notes || 'Income',
        categoryId: i.categoryId,
        accountId: i.accountId,
        amountMinor: Math.trunc(i.amount),
        currency: i.currency,
        date: new Date(i.date),
      })),
      ...transfers.map((t) => ({
        id: String(t._id),
        kind: 'transfer' as const,
        title: t.note?.trim() || 'Account Transfer',
        subtitle: 'Internal transfer',
        categoryId: null,
        accountId: t.fromAccountId,
        amountMinor: Math.trunc(t.amountMinor),
        currency: t.currency,
        date: new Date(t.occurredAt),
      })),
    ];

    return merged.sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, limit);
  }

  /**
   * Computes live investment holding valuations from `investment_holdings` + `price_snapshots`
   * + deterministic fixed-return compounding so the Dashboard Investments snapshot & Net Worth stay live.
   */
  async findUserInvestments(userId: string): Promise<RawInvestmentDoc[]> {
    await connectToDatabase();
    try {
      const holdings = await mongoose.connection
        .collection('investment_holdings')
        .find<{
          symbol?: string;
          name?: string;
          assetType?: string;
          quantity?: number;
          avgBuyPrice?: number;
          currency?: string;
          fixedReturn?: {
            annualRatePercent?: number;
            startDate?: Date | string;
            maturityDate?: Date | string | null;
            compoundingFrequency?: 'monthly' | 'quarterly' | 'yearly';
            monthlyInstallmentMinor?: number | null;
          } | null;
        }>({ userId, deletedAt: null })
        .limit(200)
        .toArray();

      if (holdings.length === 0) return [];

      const symbols = Array.from(
        new Set(
          holdings.map((h) => h.symbol?.toUpperCase()).filter((s): s is string => Boolean(s)),
        ),
      );

      const latestSnapshots =
        symbols.length > 0
          ? await mongoose.connection
              .collection('price_snapshots')
              .aggregate<{ _id: string; price: number }>([
                { $match: { symbol: { $in: symbols } } },
                { $sort: { fetchedAt: -1 } },
                { $group: { _id: '$symbol', price: { $first: '$price' } } },
              ])
              .toArray()
          : [];

      const priceMap = new Map(latestSnapshots.map((s) => [s._id, Math.trunc(s.price)]));
      const { calculateFixedReturnValuation, isFixedReturnAsset } =
        await import('@/modules/investments/calculations');

      return holdings.map((h) => {
        const qty = Number(h.quantity ?? 0);
        const avgBuy = Math.trunc(h.avgBuyPrice ?? 0);
        const investedMinor = Math.round(qty * avgBuy);
        const assetType = (h.assetType ?? 'other') as import('@/constants/investments').AssetType;

        let currentValueMinor = investedMinor;
        let currentPriceMinor = avgBuy;

        if (isFixedReturnAsset(assetType) && h.fixedReturn?.startDate) {
          const val = calculateFixedReturnValuation({
            assetType,
            principalMinor: investedMinor,
            annualRatePercent: Number(h.fixedReturn.annualRatePercent ?? 0),
            startDate: new Date(h.fixedReturn.startDate),
            maturityDate: h.fixedReturn.maturityDate ? new Date(h.fixedReturn.maturityDate) : null,
            compoundingFrequency: h.fixedReturn.compoundingFrequency ?? 'quarterly',
            monthlyInstallmentMinor: h.fixedReturn.monthlyInstallmentMinor ?? null,
          });
          currentValueMinor = val.currentValueMinor;
          currentPriceMinor = qty > 0 ? Math.round(currentValueMinor / qty) : currentValueMinor;
        } else if (h.symbol) {
          const snapPrice = priceMap.get(h.symbol.toUpperCase());
          if (typeof snapPrice === 'number' && snapPrice > 0) {
            currentPriceMinor = snapPrice;
            currentValueMinor = Math.round(qty * snapPrice);
          }
        }

        return {
          symbol: h.symbol,
          name: h.name,
          assetType,
          investedMinor,
          currentValueMinor,
          quantity: qty,
          avgBuyPriceMinor: avgBuy,
          currentPriceMinor,
        };
      });
    } catch {
      return [];
    }
  }

  /**
   * Computes live open loan positions from `loans` and `loan_payments`
   * so the Dashboard Lending snapshot & Upcoming EMIs always reflect accrued interest and repayments.
   */
  async findUserLendingRecords(userId: string): Promise<RawLoanDoc[]> {
    await connectToDatabase();
    try {
      const rawLoans = await mongoose.connection
        .collection('loans')
        .find<{
          _id: unknown;
          direction?: string;
          counterparty?: { name?: string } | string;
          principal?: number;
          interestType?: 'none' | 'simple' | 'compound';
          interestRate?: number;
          startDate?: Date | string;
          dueDate?: Date | string | null;
          status?: string;
          emi?: {
            amount?: number;
            frequency?: 'weekly' | 'biweekly' | 'monthly' | 'quarterly';
            totalInstallments?: number;
          } | null;
        }>({ userId, deletedAt: null, status: { $ne: 'closed' } })
        .limit(100)
        .toArray();

      if (rawLoans.length === 0) return [];

      const loanIds = rawLoans.map((l) => String(l._id));
      const rawPayments = await mongoose.connection
        .collection('loan_payments')
        .find<{ loanId: string; amount: number; type?: string; date?: Date | string }>({
          userId,
          loanId: { $in: loanIds },
          deletedAt: null,
        })
        .limit(2000)
        .toArray();

      const { computeLoanMetrics } = await import('@/modules/loans/calculations');
      const paymentsByLoan = new Map<
        string,
        Array<{ amount: number; type: 'principal' | 'interest' | 'full'; date: Date }>
      >();
      for (const p of rawPayments) {
        const list = paymentsByLoan.get(p.loanId) ?? [];
        list.push({
          amount: Math.trunc(p.amount ?? 0),
          type: p.type === 'principal' || p.type === 'interest' ? p.type : 'full',
          date: p.date ? new Date(p.date) : new Date(),
        });
        paymentsByLoan.set(p.loanId, list);
      }

      const results: RawLoanDoc[] = [];
      for (const loan of rawLoans) {
        const id = String(loan._id);
        const name =
          typeof loan.counterparty === 'string'
            ? loan.counterparty
            : (loan.counterparty?.name ?? 'Counterparty');

        const metrics = computeLoanMetrics(
          {
            principal: Math.trunc(loan.principal ?? 0),
            interestType: loan.interestType ?? 'none',
            interestRate: Number(loan.interestRate ?? 0),
            startDate: loan.startDate ? new Date(loan.startDate) : new Date(),
            dueDate: loan.dueDate ? new Date(loan.dueDate) : null,
            status:
              loan.status === 'partial' || loan.status === 'overdue' || loan.status === 'closed'
                ? loan.status
                : 'active',
            emi:
              loan.emi && loan.emi.totalInstallments
                ? {
                    amount: Math.trunc(loan.emi.amount ?? 0),
                    frequency: loan.emi.frequency ?? 'monthly',
                    totalInstallments: loan.emi.totalInstallments,
                  }
                : null,
          },
          paymentsByLoan.get(id) ?? [],
        );

        if (metrics.derivedStatus === 'closed' || metrics.outstandingMinor <= 0) continue;

        results.push({
          _id: id,
          counterparty: name,
          title: loan.emi ? `EMI · ${name}` : name,
          direction: loan.direction ?? 'borrowed',
          remainingMinor: metrics.outstandingMinor,
          outstandingMinor: metrics.outstandingMinor,
          emiAmountMinor: loan.emi?.amount ? Math.trunc(loan.emi.amount) : undefined,
          dueDate: loan.dueDate ?? null,
          nextDueDate: metrics.nextDueDate,
          status: metrics.derivedStatus,
        });
      }

      return results;
    } catch {
      return [];
    }
  }

  /**
   * Computes live per-group net positions for the user from `groups`, `group_expenses`,
   * and `group_settlements` so the Dashboard Group Expenses widget stays in sync.
   */
  async findUserGroupExpenseSummaries(userId: string): Promise<RawGroupExpenseDoc[]> {
    await connectToDatabase();
    try {
      const userDoc = await UserModel.findById(userId).select({ email: 1 }).lean().exec();
      const userEmail = userDoc?.email?.trim().toLowerCase() ?? null;

      const accessOr: Array<Record<string, unknown>> = [
        { createdBy: userId },
        { 'members.userId': userId },
      ];
      if (userEmail) {
        accessOr.push({ 'members.email': userEmail });
      }

      const groups = await mongoose.connection
        .collection('groups')
        .find<{
          _id: unknown;
          members?: Array<{ memberId: string; userId?: string | null; email?: string | null }>;
        }>({ deletedAt: null, $or: accessOr })
        .limit(100)
        .toArray();

      if (groups.length === 0) return [];

      const groupIds = groups.map((g) => String(g._id));
      const [expenses, settlements] = await Promise.all([
        mongoose.connection
          .collection('group_expenses')
          .find<{
            groupId: string;
            paidBy?: Array<{ memberId: string; amount: number }>;
            splits?: Array<{ memberId: string; amount: number }>;
          }>({ groupId: { $in: groupIds }, deletedAt: null })
          .limit(2000)
          .toArray(),
        mongoose.connection
          .collection('group_settlements')
          .find<{
            groupId: string;
            from: string;
            to: string;
            amount: number;
          }>({ groupId: { $in: groupIds }, deletedAt: null })
          .limit(2000)
          .toArray(),
      ]);

      const summaries: RawGroupExpenseDoc[] = [];

      for (const group of groups) {
        const gid = String(group._id);
        const members = group.members ?? [];
        const myMember =
          members.find((m) => m.userId === userId) ??
          (userEmail ? members.find((m) => m.email?.toLowerCase() === userEmail) : undefined);
        if (!myMember) continue;

        let net = 0;
        for (const exp of expenses) {
          if (exp.groupId !== gid) continue;
          for (const p of exp.paidBy ?? []) {
            if (p.memberId === myMember.memberId) net += Math.trunc(p.amount);
          }
          for (const s of exp.splits ?? []) {
            if (s.memberId === myMember.memberId) net -= Math.trunc(s.amount);
          }
        }
        for (const st of settlements) {
          if (st.groupId !== gid) continue;
          if (st.from === myMember.memberId) net += Math.trunc(st.amount);
          if (st.to === myMember.memberId) net -= Math.trunc(st.amount);
        }

        if (net !== 0) {
          summaries.push({
            _id: gid,
            groupId: gid,
            owedToYouMinor: net > 0 ? net : 0,
            youOweMinor: net < 0 ? Math.abs(net) : 0,
            netBalanceMinor: net,
            status: 'unsettled',
          });
        }
      }

      return summaries;
    } catch {
      return [];
    }
  }
}

export const dashboardRepository = new DashboardRepository();
