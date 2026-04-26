import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@/constants/cache';
import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import { DASHBOARD_LIMITS } from '@/constants/dashboard';
import { AiSchemaType, generateStructuredJson, stripPiiForAi } from '@/lib/ai';
import { ValidationError } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import { bumpCacheVersion, cacheGet, cacheSet, getCacheVersion } from '@/lib/redis';
import { computeCreditCardMetrics, maskLast4 } from '@/modules/accounts/calculations';
import {
  buildCashFlowWaterfall,
  buildGroundedDashboardInsights,
  buildNetWorthTrend,
  buildSpendingHeatmap,
  buildWeekdayPattern,
  computeDeltaPercent,
  computeFinancialHealthScore,
  computeSavingsRate,
  mergeIncomeExpenseSeries,
  normalizeDashboardPreferences,
  pickDashboardChartColor,
  resolveDashboardDateRange,
} from '@/modules/dashboard/calculations';
import { dashboardRepository } from '@/modules/dashboard/repository';
import type {
  CategorySpendSliceDTO,
  DashboardAccountCardDTO,
  DashboardAdvisorAnswerDTO,
  DashboardAdvisorQuestionInput,
  DashboardBudgetRingDTO,
  DashboardOverviewResponse,
  DashboardPreferencesDTO,
  DashboardQueryInput,
  InvestmentAllocationSliceDTO,
  InvestmentMoverDTO,
  InvestmentsSnapshotDTO,
  LendingSnapshotDTO,
  OverdueLendingItemDTO,
  UpcomingBillItemDTO,
  UpdateDashboardPreferencesInput,
} from '@/modules/dashboard/schema';
import {
  evaluateBudgetProgress,
  resolveExpenseSummaryWindows,
} from '@/modules/expenses/calculations';
import { netWorthService } from '@/modules/networth/server';

function resolveCurrency(raw?: string): CurrencyCode {
  if (raw && (SUPPORTED_CURRENCY_CODES as readonly string[]).includes(raw)) {
    return raw as CurrencyCode;
  }
  return DEFAULT_CURRENCY;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export const dashboardService = {
  /**
   * Returns the complete aggregated Dashboard Command Center payload for the requested range,
   * served from Upstash Redis (60s TTL) when warm and invalidated on any financial write.
   */
  async getOverview(
    userId: string,
    query: DashboardQueryInput,
  ): Promise<DashboardOverviewResponse> {
    const now = new Date();
    const resolved = resolveDashboardDateRange(query.range, query.from, query.to, now);
    const version = await getCacheVersion(CACHE_KEYS.DASHBOARD_VERSION(userId));
    const cacheKey = CACHE_KEYS.DASHBOARD_OVERVIEW(userId, version, resolved.cacheKey);

    const cached = await cacheGet<DashboardOverviewResponse>(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    const heatmapStartUtc = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) -
        (DASHBOARD_LIMITS.HEATMAP_LOOKBACK_DAYS - 1) * DAY_MS,
    );
    const sixMonthsStartUtc = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1, 0, 0, 0, 0),
    );
    const budgetWindows = resolveExpenseSummaryWindows(undefined, now);
    const upcomingHorizonUtc = new Date(now.getTime() + DASHBOARD_LIMITS.UPCOMING_WINDOW_DAYS * DAY_MS);

    const [
      userDoc,
      incomeFacet,
      expenseFacet,
      accounts,
      categories,
      budgets,
      upcomingRecurring,
      recentRaw,
      rawInvestments,
      rawLoans,
      rawGroupExpenses,
      netWorthSummary,
      netWorthHistory,
    ] = await Promise.all([
      dashboardRepository.findUserSummary(userId),
      dashboardRepository.aggregateIncomeMetrics({
        userId,
        fromUtc: resolved.fromUtc,
        toUtc: resolved.toUtc,
        prevFromUtc: resolved.prevFromUtc,
        prevToUtc: resolved.prevToUtc,
        sixMonthsStartUtc,
      }),
      dashboardRepository.aggregateExpenseMetrics({
        userId,
        fromUtc: resolved.fromUtc,
        toUtc: resolved.toUtc,
        prevFromUtc: resolved.prevFromUtc,
        prevToUtc: resolved.prevToUtc,
        heatmapStartUtc,
        currentMonthStartUtc: budgetWindows.monthStartUtc,
        currentMonthEndUtc: budgetWindows.monthEndUtc,
        sixMonthsStartUtc,
      }),
      dashboardRepository.findActiveAccounts(userId),
      dashboardRepository.findCategories(userId),
      dashboardRepository.findActiveBudgets(userId),
      dashboardRepository.findUpcomingRecurringExpenses(userId, now, upcomingHorizonUtc),
      dashboardRepository.findRecentTransactions(userId, DASHBOARD_LIMITS.RECENT_TRANSACTIONS_LIMIT),
      dashboardRepository.findUserInvestments(userId),
      dashboardRepository.findUserLendingRecords(userId),
      dashboardRepository.findUserGroupExpenseSummaries(userId),
      netWorthService.getSummary(userId),
      netWorthService.getHistory(userId, { range: '6m' }),
    ]);

    const currency = resolveCurrency(userDoc?.currency);
    const userName = userDoc?.name ?? 'FinFlow Member';
    const timezone = userDoc?.timezone ?? 'Asia/Kolkata';
    const preferences = normalizeDashboardPreferences(userDoc?.preferences?.dashboardLayout);

    const categoryMap = new Map(categories.map((c) => [String(c._id), c]));
    const accountMap = new Map(accounts.map((a) => [String(a._id), a]));

    // --- 1. Period Income / Expense / Savings ---
    const currentIncome = Math.trunc(incomeFacet.currentTotal[0]?.totalMinor ?? 0);
    const prevIncome = Math.trunc(incomeFacet.previousTotal[0]?.totalMinor ?? 0);
    const currentExpenses = Math.trunc(expenseFacet.currentTotal[0]?.totalMinor ?? 0);
    const prevExpenses = Math.trunc(expenseFacet.previousTotal[0]?.totalMinor ?? 0);
    const currentSavings = currentIncome - currentExpenses;
    const prevSavings = prevIncome - prevExpenses;
    const currentSavingsRate = computeSavingsRate(currentIncome, currentExpenses);
    const prevSavingsRate = computeSavingsRate(prevIncome, prevExpenses);

    // --- 2. Accounts, Credit Cards & Net Worth ---
    let liquidBalanceMinor = 0;
    let creditDebtMinor = 0;
    let totalCreditLimitMinor = 0;
    let totalAccountsSum = 0;

    const upcomingItems: UpcomingBillItemDTO[] = [];

    const accountCards: DashboardAccountCardDTO[] = accounts.map((acc) => {
      const bal = Math.trunc(acc.currentBalance ?? 0);
      totalAccountsSum += bal;

      let utilizationPercent: number | null = null;
      if (acc.type === 'credit_card') {
        const cc = computeCreditCardMetrics({
          type: 'credit_card',
          currentBalance: bal,
          creditLimit: acc.creditLimit ?? null,
          billingDay: acc.billingDay ?? null,
          dueDay: acc.dueDay ?? null,
          now,
        });
        if (cc) {
          creditDebtMinor += cc.usedMinor;
          totalCreditLimitMinor += Math.trunc(acc.creditLimit ?? 0);
          utilizationPercent = cc.utilizationPercent;
          if (
            cc.nextDueDateIso &&
            cc.daysUntilDue !== null &&
            cc.daysUntilDue <= DASHBOARD_LIMITS.UPCOMING_WINDOW_DAYS &&
            cc.usedMinor > 0
          ) {
            upcomingItems.push({
              id: `cc:${String(acc._id)}`,
              title: `${acc.name} Bill Due`,
              kind: 'credit_card_due',
              amountMinor: cc.usedMinor,
              dueDate: cc.nextDueDateIso,
              daysUntilDue: cc.daysUntilDue,
              accountName: acc.name,
              subtitle: cc.dueReminderText ?? 'Credit card statement due',
            });
          }
        }
      } else {
        liquidBalanceMinor += bal;
      }

      return {
        id: String(acc._id),
        name: acc.name,
        type: acc.type,
        bankName: acc.bankName ?? null,
        maskedLast4: maskLast4(acc.last4),
        currency: resolveCurrency(acc.currency),
        currentBalance: bal,
        color: acc.color || '#38BDF8',
        creditLimit: acc.creditLimit ?? null,
        utilizationPercent,
      };
    });

    // --- 3. Investments Snapshot ---
    let investedMinor = 0;
    let currentInvestmentValueMinor = 0;
    const movers: InvestmentMoverDTO[] = [];
    const allocationMap = new Map<string, number>();

    for (const inv of rawInvestments) {
      const invested = Math.trunc(
        inv.investedMinor ?? (inv.quantity ?? 0) * (inv.avgBuyPriceMinor ?? 0),
      );
      const currentVal = Math.trunc(
        inv.currentValueMinor ?? (inv.quantity ?? 0) * (inv.currentPriceMinor ?? 0),
      );
      if (invested <= 0 && currentVal <= 0) continue;

      investedMinor += invested;
      currentInvestmentValueMinor += currentVal;

      const pnlMinor = currentVal - invested;
      const pnlPercent = invested > 0 ? Math.round((pnlMinor / invested) * 1000) / 10 : 0;
      movers.push({
        symbol: inv.symbol ?? inv.name ?? 'ASSET',
        name: inv.name ?? inv.symbol ?? 'Holding',
        pnlMinor,
        pnlPercent,
      });

      const assetType = (inv.assetType ?? inv.type ?? 'other').toLowerCase();
      allocationMap.set(assetType, (allocationMap.get(assetType) ?? 0) + currentVal);
    }

    const sortedByPnl = [...movers].sort((a, b) => b.pnlPercent - a.pnlPercent);
    const topGainer = sortedByPnl[0] && sortedByPnl[0].pnlMinor > 0 ? sortedByPnl[0] : null;
    const worst = sortedByPnl[sortedByPnl.length - 1];
    const topLoser = worst && worst.pnlMinor < 0 ? worst : null;

    const allocation: InvestmentAllocationSliceDTO[] = [...allocationMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([assetType, valueMinor], idx) => ({
        assetType,
        label: assetType.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase()),
        valueMinor,
        sharePercent:
          currentInvestmentValueMinor > 0
            ? Math.round((valueMinor / currentInvestmentValueMinor) * 1000) / 10
            : 0,
        color: pickDashboardChartColor(idx),
      }));

    const totalInvPnlMinor = currentInvestmentValueMinor - investedMinor;
    const investmentsSnapshot: InvestmentsSnapshotDTO = {
      holdingsCount: movers.length,
      investedMinor,
      currentValueMinor: currentInvestmentValueMinor,
      totalPnlMinor: totalInvPnlMinor,
      totalPnlPercent:
        investedMinor > 0 ? Math.round((totalInvPnlMinor / investedMinor) * 1000) / 10 : 0,
      topGainer,
      topLoser,
      allocation,
    };

    // --- 4. Lending & Loans Snapshot (+ Upcoming EMIs) ---
    let willReceiveMinor = 0;
    let youOweLendingMinor = 0;
    const overdueItems: OverdueLendingItemDTO[] = [];

    for (const loan of rawLoans) {
      const rem = Math.max(0, Math.trunc(loan.remainingMinor ?? loan.outstandingMinor ?? 0));
      const dir = (loan.direction ?? loan.type ?? '').toLowerCase();
      const isLent = dir === 'lent' || dir === 'receivable' || dir === 'given';
      if (isLent) {
        willReceiveMinor += rem;
      } else {
        youOweLendingMinor += rem;
      }

      const rawDue = loan.nextDueDate ?? loan.dueDate;
      if (rawDue && rem > 0) {
        const dueDate = new Date(rawDue);
        if (!Number.isNaN(dueDate.getTime())) {
          const diffDays = Math.ceil((dueDate.getTime() - now.getTime()) / DAY_MS);
          const name = loan.counterparty ?? loan.personName ?? loan.title ?? 'Counterparty';
          if (diffDays < 0) {
            overdueItems.push({
              id: String(loan._id),
              counterparty: name,
              direction: isLent ? 'lent' : 'borrowed',
              remainingMinor: rem,
              dueDate: dueDate.toISOString(),
              daysOverdue: Math.abs(diffDays),
            });
          } else if (diffDays <= DASHBOARD_LIMITS.UPCOMING_WINDOW_DAYS && !isLent) {
            upcomingItems.push({
              id: `emi:${String(loan._id)}`,
              title: loan.title ?? `EMI · ${name}`,
              kind: 'emi',
              amountMinor: Math.trunc(loan.emiAmountMinor ?? rem),
              dueDate: dueDate.toISOString(),
              daysUntilDue: diffDays,
              accountName: null,
              subtitle: `Due in ${diffDays} ${diffDays === 1 ? 'day' : 'days'}`,
            });
          }
        }
      }
    }

    const lendingSnapshot: LendingSnapshotDTO = {
      willReceiveMinor,
      youOweMinor: youOweLendingMinor,
      activeCount: rawLoans.length,
      overdueCount: overdueItems.length,
      overdueItems: overdueItems.sort((a, b) => b.daysOverdue - a.daysOverdue).slice(0, 5),
    };

    // --- 5. Group Expenses Snapshot ---
    let groupYouOwe = 0;
    let groupOwedToYou = 0;
    const groupIds = new Set<string>();
    for (const grp of rawGroupExpenses) {
      if (grp.groupId) groupIds.add(grp.groupId);
      if (typeof grp.youOweMinor === 'number') groupYouOwe += Math.max(0, Math.trunc(grp.youOweMinor));
      if (typeof grp.owedToYouMinor === 'number')
        groupOwedToYou += Math.max(0, Math.trunc(grp.owedToYouMinor));
    }

    const groupExpensesSnapshot = {
      youOweMinor: groupYouOwe,
      owedToYouMinor: groupOwedToYou,
      netBalanceMinor: groupOwedToYou - groupYouOwe,
      unsettledCount: rawGroupExpenses.length,
      groupCount: groupIds.size,
    };

    // --- 6. Unified Net Worth from NetWorthService (accounts + investments + assets - liabilities - borrowed loans) ---
    const netWorthMinor = netWorthSummary.breakdown.netWorthMinor;
    const prevNetWorthMinor =
      netWorthSummary.previousMonthNetWorthMinor !== null
        ? netWorthSummary.previousMonthNetWorthMinor
        : netWorthMinor - currentSavings;
    const prevBalanceMinor = totalAccountsSum - currentSavings;

    const sixMonthFlowMap = new Map<string, number>();
    for (const row of incomeFacet.recentSixMonths) {
      sixMonthFlowMap.set(row._id, (sixMonthFlowMap.get(row._id) ?? 0) + Math.trunc(row.totalMinor));
    }
    for (const row of expenseFacet.recentSixMonths) {
      sixMonthFlowMap.set(row._id, (sixMonthFlowMap.get(row._id) ?? 0) - Math.trunc(row.totalMinor));
    }
    const netWorthTrend =
      netWorthHistory.points.length >= 2
        ? netWorthHistory.points.slice(-6).map((pt) => ({
            monthKey: pt.monthKey,
            label: pt.label,
            netWorthMinor: pt.netWorthMinor,
          }))
        : buildNetWorthTrend(
            netWorthMinor,
            [...sixMonthFlowMap.entries()].map(([monthKey, netDeltaMinor]) => ({
              monthKey,
              netDeltaMinor,
            })),
            6,
            now,
          );

    // --- 7. Income vs Expense Series ---
    const monthlySeries = mergeIncomeExpenseSeries(
      incomeFacet.monthlySeries.map((r) => ({ key: r._id, totalMinor: r.totalMinor })),
      expenseFacet.monthlySeries.map((r) => ({ key: r._id, totalMinor: r.totalMinor })),
      'monthly',
    );
    const dailySeries = mergeIncomeExpenseSeries(
      incomeFacet.dailySeries.map((r) => ({ key: r._id, totalMinor: r.totalMinor })),
      expenseFacet.dailySeries.map((r) => ({ key: r._id, totalMinor: r.totalMinor })),
      'daily',
    );

    // --- 8. Expense by Category Donut & Cash Flow Waterfall ---
    const categorySlices: CategorySpendSliceDTO[] = expenseFacet.categoryBreakdown.map((row, idx) => {
      const cat = categoryMap.get(row._id);
      const totalMinor = Math.max(0, Math.trunc(row.totalMinor));
      return {
        categoryId: row._id,
        name: cat?.name ?? 'Uncategorized',
        color: cat?.color || pickDashboardChartColor(idx),
        totalMinor,
        count: row.count,
        sharePercent:
          currentExpenses > 0 ? Math.round((totalMinor / currentExpenses) * 1000) / 10 : 0,
      };
    });

    const waterfall = buildCashFlowWaterfall(currentIncome, categorySlices);

    // --- 9. Spending Heatmap & Weekday Pattern ---
    const { heatmap, maxDailyMinor } = buildSpendingHeatmap(
      expenseFacet.heatmapDaily.map((r) => ({
        dateKey: r._id,
        totalMinor: r.totalMinor,
        count: r.count,
      })),
      DASHBOARD_LIMITS.HEATMAP_LOOKBACK_DAYS,
      now,
    );
    const { weekdays, peakWeekday } = buildWeekdayPattern(
      expenseFacet.weekdayPattern.map((r) => ({
        mongoDayOfWeek: r._id,
        totalMinor: r.totalMinor,
        count: r.count,
      })),
    );

    // --- 10. Current-Month Budget Progress Rings ---
    const currentMonthSpendByCat = new Map(
      expenseFacet.currentMonthByCategory.map((r) => [r._id, Math.trunc(r.totalMinor)]),
    );
    const currentMonthTotalSpend = expenseFacet.currentMonthByCategory.reduce(
      (sum, r) => sum + Math.trunc(r.totalMinor),
      0,
    );

    let totalBudgetedMinor = 0;
    const budgetRings: DashboardBudgetRingDTO[] = budgets.map((b) => {
      const spentMinor =
        b.categoryId === null
          ? currentMonthTotalSpend
          : (currentMonthSpendByCat.get(b.categoryId) ?? 0);
      const evalResult = evaluateBudgetProgress({
        spentMinor,
        limitMinor: b.amount,
        alertThreshold: b.alertThreshold,
        monthKey: budgetWindows.monthKey,
        thresholdAlertSentMonth: b.thresholdAlertSentMonth,
        exceededAlertSentMonth: b.exceededAlertSentMonth,
      });
      if (b.categoryId !== null || budgets.length === 1) {
        totalBudgetedMinor += Math.trunc(b.amount);
      }

      const cat = b.categoryId ? categoryMap.get(b.categoryId) : null;
      return {
        id: String(b._id),
        categoryId: b.categoryId,
        label: b.categoryId === null ? 'Overall Monthly' : (cat?.name ?? 'Category'),
        limitMinor: Math.trunc(b.amount),
        spentMinor: evalResult.spentMinor,
        remainingMinor: evalResult.remainingMinor,
        overBudgetMinor: evalResult.overBudgetMinor,
        percentUsed: evalResult.percentUsed,
        alertThreshold: Math.trunc(b.alertThreshold),
        status: evalResult.status,
      };
    });

    const overBudgets = budgetRings.filter((b) => b.status === 'exceeded');
    const warningBudgets = budgetRings.filter((b) => b.status === 'warning');

    // --- 11. Upcoming Recurring Bills (Next 30 Days) ---
    for (const rec of upcomingRecurring) {
      const nextDue = rec.recurrenceRule?.nextRunAt ? new Date(rec.recurrenceRule.nextRunAt) : null;
      if (!nextDue) continue;
      const daysUntilDue = Math.max(0, Math.ceil((nextDue.getTime() - now.getTime()) / DAY_MS));
      const acc = accountMap.get(rec.accountId);
      upcomingItems.push({
        id: `rec:${String(rec._id)}`,
        title: rec.merchant,
        kind: 'recurring_bill',
        amountMinor: Math.trunc(rec.amount),
        dueDate: nextDue.toISOString(),
        daysUntilDue,
        accountName: acc?.name ?? null,
        subtitle: `Recurring ${rec.recurrenceRule?.frequency ?? 'monthly'} bill`,
      });
    }

    upcomingItems.sort((a, b) => a.daysUntilDue - b.daysUntilDue);
    const totalUpcomingMinor = upcomingItems.reduce((sum, item) => sum + item.amountMinor, 0);

    // --- 12. Recent 10 Transactions ---
    const recentTransactions = recentRaw.map((item) => {
      const cat = item.categoryId ? categoryMap.get(item.categoryId) : null;
      const acc = accountMap.get(item.accountId);
      return {
        id: item.id,
        kind: item.kind,
        title: item.title,
        subtitle: item.subtitle,
        categoryName: item.kind === 'transfer' ? 'Transfer' : (cat?.name ?? 'General'),
        accountName: acc?.name ?? 'Account',
        amountMinor: item.amountMinor,
        currency: resolveCurrency(item.currency),
        date: item.date.toISOString(),
      };
    });

    // --- 13. Financial Health Score (0-100) ---
    const monthlyBurnEstimate =
      currentMonthTotalSpend > 0
        ? currentMonthTotalSpend
        : currentExpenses > 0
          ? currentExpenses
          : 0;

    const healthScore = computeFinancialHealthScore({
      incomeMinor: currentIncome,
      expenseMinor: currentExpenses,
      liquidBalanceMinor,
      monthlyBurnMinor: monthlyBurnEstimate,
      creditUsedMinor: creditDebtMinor,
      creditLimitMinor: totalCreditLimitMinor,
      budgetsTotal: budgetRings.length,
      budgetsExceeded: overBudgets.length,
      budgetsWarning: warningBudgets.length,
      overdueLendingCount: lendingSnapshot.overdueCount,
    });

    // --- 14. Grounded AI Insights ---
    const expenseDelta = computeDeltaPercent(currentExpenses, prevExpenses);
    const aiInsights = buildGroundedDashboardInsights({
      currency,
      incomeMinor: currentIncome,
      expenseMinor: currentExpenses,
      expenseDeltaPercent: expenseDelta,
      savingsRate: currentSavingsRate,
      topCategory: categorySlices[0] ?? null,
      overBudgets,
      upcomingCount: upcomingItems.length,
      upcomingTotalMinor: totalUpcomingMinor,
    });

    const response: DashboardOverviewResponse = {
      generatedAt: now.toISOString(),
      cached: false,
      user: {
        name: userName,
        currency,
        timezone,
      },
      period: {
        range: resolved.range,
        label: resolved.label,
        from: resolved.fromUtc.toISOString(),
        to: resolved.toUtc.toISOString(),
        previousFrom: resolved.prevFromUtc.toISOString(),
        previousTo: resolved.prevToUtc.toISOString(),
        comparisonLabel: resolved.comparisonLabel,
      },
      preferences,
      kpis: {
        netWorth: {
          value: netWorthMinor,
          previousValue: prevNetWorthMinor,
          deltaPercent: computeDeltaPercent(netWorthMinor, prevNetWorthMinor),
        },
        totalBalance: {
          value: totalAccountsSum,
          previousValue: prevBalanceMinor,
          deltaPercent: computeDeltaPercent(totalAccountsSum, prevBalanceMinor),
        },
        income: {
          value: currentIncome,
          previousValue: prevIncome,
          deltaPercent: computeDeltaPercent(currentIncome, prevIncome),
        },
        expenses: {
          value: currentExpenses,
          previousValue: prevExpenses,
          deltaPercent: expenseDelta,
        },
        savings: {
          value: currentSavings,
          previousValue: prevSavings,
          deltaPercent: computeDeltaPercent(currentSavings, prevSavings),
        },
        savingsRate: {
          value: currentSavingsRate,
          previousValue: prevSavingsRate,
          deltaPoints:
            currentIncome > 0 || prevIncome > 0
              ? Math.round((currentSavingsRate - prevSavingsRate) * 10) / 10
              : null,
        },
      },
      incomeVsExpense: {
        monthly: monthlySeries,
        daily: dailySeries,
      },
      expenseByCategory: {
        totalMinor: currentExpenses,
        items: categorySlices,
      },
      cashFlow: {
        waterfall,
        netSavingsSeries: monthlySeries.length >= 2 ? monthlySeries : dailySeries,
      },
      spendingPatterns: {
        heatmap,
        maxDailyMinor,
        weekdays,
        peakWeekday,
      },
      budgets: {
        monthKey: budgetWindows.monthKey,
        totalBudgetedMinor,
        totalSpentMinor: currentMonthTotalSpend,
        overBudgetCount: overBudgets.length,
        warningCount: warningBudgets.length,
        items: budgetRings,
      },
      accountsOverview: {
        totalNetWorthMinor: netWorthMinor,
        liquidBalanceMinor,
        creditDebtMinor,
        accounts: accountCards,
        netWorthTrend,
      },
      investments: investmentsSnapshot,
      lending: lendingSnapshot,
      groupExpenses: groupExpensesSnapshot,
      upcoming: {
        windowDays: DASHBOARD_LIMITS.UPCOMING_WINDOW_DAYS,
        totalDueMinor: totalUpcomingMinor,
        items: upcomingItems.slice(0, 10),
      },
      recentTransactions,
      aiInsights,
      healthScore,
    };

    await cacheSet(cacheKey, response, CACHE_TTL_SECONDS.DASHBOARD_SUMMARY);
    return response;
  },

  /**
   * Saves the user's dashboard widget order & visibility preferences and invalidates cached views.
   */
  async updatePreferences(
    userId: string,
    input: UpdateDashboardPreferencesInput,
  ): Promise<DashboardPreferencesDTO> {
    const normalized = normalizeDashboardPreferences(input);
    await dashboardRepository.updateDashboardPreferences(userId, normalized);
    await bumpCacheVersion(CACHE_KEYS.DASHBOARD_VERSION(userId));
    return normalized;
  },

  /**
   * Answers user questions with real aggregated dashboard context through FinFlow's
   * provider-agnostic AI chain (Gemini 6-key rotation -> Grok -> NVIDIA NIM).
   * Strips PII and strictly forbids inventing numbers.
   */
  async askAdvisor(
    userId: string,
    input: DashboardAdvisorQuestionInput,
  ): Promise<DashboardAdvisorAnswerDTO> {
    const sanitizedQuestion = stripPiiForAi(input.question);
    if (sanitizedQuestion.length < 3) {
      throw new ValidationError('Please provide a clear financial question');
    }

    const overview = await this.getOverview(userId, {
      range: input.range,
      from: input.from,
      to: input.to,
    });
    const cur = overview.user.currency;

    // Pass ONLY non-PII aggregated metrics formatted in user's currency
    const contextSummary = {
      period: overview.period.label,
      currency: cur,
      netWorth: formatMoney(overview.kpis.netWorth.value, { currency: cur }),
      totalBalance: formatMoney(overview.kpis.totalBalance.value, { currency: cur }),
      income: formatMoney(overview.kpis.income.value, { currency: cur }),
      expenses: formatMoney(overview.kpis.expenses.value, { currency: cur }),
      savings: formatMoney(overview.kpis.savings.value, { currency: cur }),
      savingsRatePercent: overview.kpis.savingsRate.value,
      healthScore: `${overview.healthScore.score}/100 (${overview.healthScore.band})`,
      topExpenseCategories: overview.expenseByCategory.items.slice(0, 5).map((c) => ({
        category: c.name,
        amount: formatMoney(c.totalMinor, { currency: cur }),
        sharePercent: c.sharePercent,
      })),
      overBudgetCategories: overview.budgets.items
        .filter((b) => b.status === 'exceeded')
        .map((b) => ({
          budget: b.label,
          spent: formatMoney(b.spentMinor, { currency: cur }),
          limit: formatMoney(b.limitMinor, { currency: cur }),
        })),
      upcomingNext30DaysTotal: formatMoney(overview.upcoming.totalDueMinor, { currency: cur }),
      investments: {
        invested: formatMoney(overview.investments.investedMinor, { currency: cur }),
        currentValue: formatMoney(overview.investments.currentValueMinor, { currency: cur }),
        pnlPercent: overview.investments.totalPnlPercent,
      },
      lending: {
        willReceive: formatMoney(overview.lending.willReceiveMinor, { currency: cur }),
        youOwe: formatMoney(overview.lending.youOweMinor, { currency: cur }),
        overdueCount: overview.lending.overdueCount,
      },
    };

    const aiResponse = await generateStructuredJson({
      systemInstruction:
        'You are FinFlow AI Advisor, a concise personal finance analyst. ' +
        'Use ONLY the exact numbers provided in the JSON context—NEVER invent, estimate, or hallucinate financial figures, interest rates, or stock prices. ' +
        'If a requested figure is zero or absent in context, explicitly state that no data is recorded yet. ' +
        'Return valid JSON matching { "answer": string, "bulletPoints": string[] } with a 2-3 sentence summary answer and 2-4 short actionable bullet points.',
      userPrompt: `User financial snapshot (PII removed):\n${JSON.stringify(contextSummary)}\n\nUser question: ${sanitizedQuestion}`,
      geminiSchema: {
        type: AiSchemaType.OBJECT,
        properties: {
          answer: { type: AiSchemaType.STRING },
          bulletPoints: {
            type: AiSchemaType.ARRAY,
            items: { type: AiSchemaType.STRING },
          },
        },
        required: ['answer', 'bulletPoints'],
      },
    });

    let parsed: { answer?: string; bulletPoints?: unknown };
    try {
      parsed = JSON.parse(aiResponse.text) as { answer?: string; bulletPoints?: unknown };
    } catch {
      parsed = { answer: aiResponse.text.slice(0, 600), bulletPoints: [] };
    }

    const answer =
      typeof parsed.answer === 'string' && parsed.answer.trim().length > 0
        ? parsed.answer.trim()
        : 'Unable to summarize your financial snapshot for this question.';
    const bulletPoints = Array.isArray(parsed.bulletPoints)
      ? parsed.bulletPoints
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .slice(0, 5)
      : [];

    return {
      answer,
      bulletPoints,
      disclaimer: DASHBOARD_LIMITS.FINANCIAL_ADVICE_DISCLAIMER,
      provider: aiResponse.provider,
    };
  },
};
