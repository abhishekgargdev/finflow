import { CURRENCIES, DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import { sanitizeJsonForAi } from '@/lib/ai';
import { connectToDatabase } from '@/lib/mongoose';
import { AccountModel } from '@/modules/accounts/model';
import { dashboardService } from '@/modules/dashboard/service';
import { ExpenseModel } from '@/modules/expenses/model';
import { HoldingModel } from '@/modules/investments/model';
import { LoanModel, LoanPaymentModel } from '@/modules/loans/model';
import type { DeterministicInsightInput } from './calculations';
import { calculateGoalMetrics } from './calculations';
import { goalRepository } from './repository';

export interface FinancialContextSnapshot {
  currency: CurrencyCode;
  periodLabel: string;
  netWorthDisplay: string;
  liquidCashDisplay: string;
  creditDebtDisplay: string;
  monthlyIncomeDisplay: string;
  monthlyExpenseDisplay: string;
  monthlySavingsDisplay: string;
  savingsRatePercent: number;
  healthScore: number;
  healthBand: string;
  topExpenseCategories: Array<{ name: string; sharePercent: number; amountDisplay: string }>;
  budgetsSummary: {
    overBudgetCount: number;
    warningCount: number;
    alerts: Array<{ category: string; percentUsed: number }>;
  };
  subscriptionsSummary: {
    count: number;
    monthlyTotalDisplay: string;
  };
  investmentsSummary: {
    holdingsCount: number;
    investedDisplay: string;
    currentValueDisplay: string;
    pnlPercent: number;
    topHolding: { symbol: string; weightPercent: number } | null;
    topAssetClass: { name: string; weightPercent: number } | null;
  };
  lendingSummary: {
    willReceiveDisplay: string;
    youOweDisplay: string;
    overdueCount: number;
    highestBorrowedRatePercent: number;
  };
  groupExpensesSummary: {
    youOweDisplay: string;
    owedToYouDisplay: string;
  };
  activeGoals: Array<{
    name: string;
    progressPercent: number;
    requiredMonthlyDisplay: string;
    monthsRemaining: number;
    onTrack: boolean;
  }>;
  upcomingBillsCount: number;
  upcomingBillsTotalDisplay: string;
}

export interface BuiltAdvisorContext {
  snapshot: FinancialContextSnapshot;
  insightInput: DeterministicInsightInput;
  rawMinor: {
    currency: CurrencyCode;
    monthlyIncomeMinor: number;
    monthlyExpenseMinor: number;
    monthlySavingsMinor: number;
    liquidCashMinor: number;
    healthScore: number;
    healthBand: string;
    savingsRatePercent: number;
  };
}

function fmt(minor: number, currency: CurrencyCode): string {
  const cfg = CURRENCIES[currency] ?? CURRENCIES[DEFAULT_CURRENCY];
  const major = minor / cfg.minorUnitFactor;
  try {
    return new Intl.NumberFormat(cfg.locale, {
      style: 'currency',
      currency: cfg.code,
      maximumFractionDigits: 0,
    }).format(major);
  } catch {
    return `${cfg.symbol}${Math.round(major)}`;
  }
}

function normalizeToMonthlyMinor(amountMinor: number, frequency?: string, interval = 1): number {
  const safeInterval = Math.max(1, interval);
  switch (frequency) {
    case 'daily':
      return Math.round((amountMinor * 30) / safeInterval);
    case 'weekly':
      return Math.round((amountMinor * 4.333) / safeInterval);
    case 'yearly':
      return Math.round(amountMinor / (12 * safeInterval));
    default:
      return Math.round(amountMinor / safeInterval);
  }
}

/**
 * Aggregates a compact, strictly PII-stripped financial snapshot for a user across
 * all FinFlow modules (accounts, cash flow, budgets, subscriptions, investments, loans,
 * groups, and goals). Never includes emails, phone numbers, account numbers, or raw IDs.
 */
export async function buildFinancialContext(userId: string): Promise<BuiltAdvisorContext> {
  await connectToDatabase();

  const [overview, recurringExpenses, borrowedLoans, holdings, goals, accounts] = await Promise.all([
    dashboardService.getOverview(userId, { range: 'this_month' }),
    ExpenseModel.find({ userId, deletedAt: null, isRecurring: true })
      .select('amount recurrenceRule')
      .lean(),
    LoanModel.find({
      userId,
      deletedAt: null,
      direction: 'borrowed',
      status: { $in: ['active', 'partial', 'overdue'] },
    })
      .select('_id principal interestRate status')
      .lean(),
    HoldingModel.find({ userId, deletedAt: null, quantity: { $gt: 0 } })
      .select('symbol assetType quantity avgBuyPrice')
      .lean(),
    goalRepository.listAllActive(userId),
    AccountModel.find({ userId, deletedAt: null, isArchived: false })
      .select('_id currentBalance')
      .lean(),
  ]);

  const currency: CurrencyCode = overview.user.currency ?? DEFAULT_CURRENCY;
  const accountBalanceMap = new Map<string, number>();
  for (const acc of accounts) {
    accountBalanceMap.set(String(acc._id), acc.currentBalance);
  }

  // Recurring subscription monthly total
  let subscriptionMonthlyMinor = 0;
  for (const exp of recurringExpenses) {
    subscriptionMonthlyMinor += normalizeToMonthlyMinor(
      exp.amount,
      exp.recurrenceRule?.frequency,
      exp.recurrenceRule?.interval ?? 1,
    );
  }

  // High-interest borrowed loans (anonymized label — never send counterparty PII to AI)
  const loanIds = borrowedLoans.map((l) => String(l._id));
  const loanPayments =
    loanIds.length > 0
      ? await LoanPaymentModel.aggregate<{ _id: string; paid: number }>([
          { $match: { userId, loanId: { $in: loanIds }, deletedAt: null } },
          { $group: { _id: '$loanId', paid: { $sum: '$amount' } } },
        ])
      : [];
  const paidMap = new Map<string, number>();
  for (const row of loanPayments) {
    paidMap.set(row._id, row.paid);
  }

  const highInterestBorrowedLoans: DeterministicInsightInput['highInterestBorrowedLoans'] = [];
  let highestBorrowedRatePercent = 0;
  for (const loan of borrowedLoans) {
    const paid = paidMap.get(String(loan._id)) ?? 0;
    const outstandingMinor = Math.max(0, loan.principal - paid);
    highestBorrowedRatePercent = Math.max(highestBorrowedRatePercent, loan.interestRate);
    if (loan.status === 'overdue' || loan.interestRate >= 10) {
      highInterestBorrowedLoans.push({
        counterpartyName: 'Borrowed Loan',
        interestRate: loan.interestRate,
        outstandingMinor,
        overdue: loan.status === 'overdue',
      });
    }
  }

  // Investment concentration metrics
  let totalHoldingCost = 0;
  const holdingValues: Array<{ symbol: string; valueMinor: number }> = [];
  for (const h of holdings) {
    const val = Math.round(h.quantity * h.avgBuyPrice);
    totalHoldingCost += val;
    holdingValues.push({ symbol: h.symbol, valueMinor: val });
  }
  holdingValues.sort((a, b) => b.valueMinor - a.valueMinor);
  const topHolding =
    holdingValues.length > 0 && totalHoldingCost > 0
      ? {
          symbol: holdingValues[0].symbol,
          weightPercent: Math.round((holdingValues[0].valueMinor / totalHoldingCost) * 1000) / 10,
        }
      : null;

  const sortedAlloc = [...overview.investments.allocation].sort(
    (a, b) => b.sharePercent - a.sharePercent,
  );
  const topAssetClass =
    sortedAlloc.length > 0
      ? { name: sortedAlloc[0].label, weightPercent: sortedAlloc[0].sharePercent }
      : null;

  const overBudgetCategories = overview.budgets.items
    .filter((b) => b.percentUsed >= b.alertThreshold)
    .map((b) => ({ name: b.label, percentUsed: b.percentUsed }));

  const activeGoalsSummary = goals.slice(0, 6).map((goal) => {
    const linkedBal = goal.linkedAccountId
      ? (accountBalanceMap.get(goal.linkedAccountId) ?? goal.currentMinor)
      : goal.currentMinor;
    const effective = Math.max(0, linkedBal);
    const metrics = calculateGoalMetrics({
      targetMinor: goal.targetMinor,
      effectiveCurrentMinor: effective,
      monthlyContributionMinor: goal.monthlyContributionMinor,
      deadline: new Date(goal.deadline),
    });
    return {
      name: goal.name,
      progressPercent: metrics.progressPercent,
      requiredMonthlyDisplay: fmt(metrics.requiredMonthlyMinor, currency),
      monthsRemaining: metrics.monthsRemaining,
      onTrack: metrics.onTrack,
    };
  });

  const snapshot: FinancialContextSnapshot = sanitizeJsonForAi({
    currency,
    periodLabel: overview.period.label,
    netWorthDisplay: fmt(overview.kpis.netWorth.value, currency),
    liquidCashDisplay: fmt(overview.accountsOverview.liquidBalanceMinor, currency),
    creditDebtDisplay: fmt(overview.accountsOverview.creditDebtMinor, currency),
    monthlyIncomeDisplay: fmt(overview.kpis.income.value, currency),
    monthlyExpenseDisplay: fmt(overview.kpis.expenses.value, currency),
    monthlySavingsDisplay: fmt(overview.kpis.savings.value, currency),
    savingsRatePercent: overview.kpis.savingsRate.value,
    healthScore: overview.healthScore.score,
    healthBand: overview.healthScore.band,
    topExpenseCategories: overview.expenseByCategory.items.slice(0, 5).map((item) => ({
      name: item.name,
      sharePercent: item.sharePercent,
      amountDisplay: fmt(item.totalMinor, currency),
    })),
    budgetsSummary: {
      overBudgetCount: overview.budgets.overBudgetCount,
      warningCount: overview.budgets.warningCount,
      alerts: overBudgetCategories.slice(0, 5).map((b) => ({
        category: b.name,
        percentUsed: b.percentUsed,
      })),
    },
    subscriptionsSummary: {
      count: recurringExpenses.length,
      monthlyTotalDisplay: fmt(subscriptionMonthlyMinor, currency),
    },
    investmentsSummary: {
      holdingsCount: overview.investments.holdingsCount,
      investedDisplay: fmt(overview.investments.investedMinor, currency),
      currentValueDisplay: fmt(overview.investments.currentValueMinor, currency),
      pnlPercent: overview.investments.totalPnlPercent,
      topHolding,
      topAssetClass,
    },
    lendingSummary: {
      willReceiveDisplay: fmt(overview.lending.willReceiveMinor, currency),
      youOweDisplay: fmt(overview.lending.youOweMinor, currency),
      overdueCount: overview.lending.overdueCount,
      highestBorrowedRatePercent,
    },
    groupExpensesSummary: {
      youOweDisplay: fmt(overview.groupExpenses.youOweMinor, currency),
      owedToYouDisplay: fmt(overview.groupExpenses.owedToYouMinor, currency),
    },
    activeGoals: activeGoalsSummary,
    upcomingBillsCount: overview.upcoming.items.length,
    upcomingBillsTotalDisplay: fmt(overview.upcoming.totalDueMinor, currency),
  });

  const insightInput: DeterministicInsightInput = {
    currency,
    monthlyIncomeMinor: overview.kpis.income.value,
    monthlyExpenseMinor: overview.kpis.expenses.value,
    savingsRatePercent: overview.kpis.savingsRate.value,
    liquidCashMinor: overview.accountsOverview.liquidBalanceMinor,
    investedValueMinor: overview.investments.currentValueMinor,
    subscriptionMonthlyMinor,
    subscriptionCount: recurringExpenses.length,
    overBudgetCategories,
    highInterestBorrowedLoans,
    topHoldingWeightPercent: topHolding?.weightPercent ?? 0,
    topHoldingSymbol: topHolding?.symbol ?? null,
    topAssetClassWeightPercent: topAssetClass?.weightPercent ?? 0,
    topAssetClassName: topAssetClass?.name ?? null,
    healthScore: overview.healthScore.score,
  };

  return {
    snapshot,
    insightInput,
    rawMinor: {
      currency,
      monthlyIncomeMinor: overview.kpis.income.value,
      monthlyExpenseMinor: overview.kpis.expenses.value,
      monthlySavingsMinor: overview.kpis.savings.value,
      liquidCashMinor: overview.accountsOverview.liquidBalanceMinor,
      healthScore: overview.healthScore.score,
      healthBand: overview.healthScore.band,
      savingsRatePercent: overview.kpis.savingsRate.value,
    },
  };
}
