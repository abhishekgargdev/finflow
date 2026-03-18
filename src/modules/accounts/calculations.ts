import { ACCOUNT_LIMITS, type AccountType } from '@/constants/accounts';
import type {
  BalanceTrendPoint,
  CreditCardMetrics,
  CreditUtilizationStatus,
  NetWorthSummary,
  ReconciliationResult,
} from '@/modules/accounts/schema';

const MONTH_SHORT_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * Formats an account's last 4 digits into a masked display token.
 */
export function maskLast4(last4: string | null | undefined): string | null {
  if (!last4 || !/^\d{4}$/.test(last4)) return null;
  return `•••• ${last4}`;
}

function clampDayToMonth(year: number, monthIndex: number, day: number): number {
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  return Math.min(Math.max(1, day), daysInMonth);
}

/**
 * Computes credit card utilization, available limit, and upcoming due-date reminder.
 * Convention: a negative currentBalance represents amount owed (used credit).
 */
export function computeCreditCardMetrics(params: {
  type: AccountType;
  currentBalance: number;
  creditLimit: number | null;
  billingDay: number | null;
  dueDay: number | null;
  now?: Date;
}): CreditCardMetrics | null {
  const { type, currentBalance, creditLimit, billingDay, dueDay, now = new Date() } = params;
  if (type !== 'credit_card' || creditLimit === null || creditLimit <= 0) {
    return null;
  }

  const usedMinor = currentBalance < 0 ? Math.abs(Math.trunc(currentBalance)) : 0;
  const availableMinor = Math.max(0, Math.trunc(creditLimit) + Math.trunc(currentBalance));
  const rawPercent = (usedMinor / creditLimit) * 100;
  const utilizationPercent = Math.round(rawPercent * 10) / 10;

  let status: CreditUtilizationStatus = 'healthy';
  if (utilizationPercent >= ACCOUNT_LIMITS.CREDIT_UTILIZATION_CRITICAL_PERCENT) {
    status = 'critical';
  } else if (utilizationPercent >= ACCOUNT_LIMITS.CREDIT_UTILIZATION_WARNING_PERCENT) {
    status = 'warning';
  }

  let nextDueDateIso: string | null = null;
  let daysUntilDue: number | null = null;
  let dueSoon = false;
  let dueReminderText: string | null = null;

  if (dueDay !== null && dueDay >= 1 && dueDay <= 31) {
    const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    let candidateYear = now.getUTCFullYear();
    let candidateMonth = now.getUTCMonth();
    let clampedDay = clampDayToMonth(candidateYear, candidateMonth, dueDay);
    let candidateUtc = Date.UTC(candidateYear, candidateMonth, clampedDay);

    if (candidateUtc < todayUtc) {
      candidateMonth += 1;
      if (candidateMonth > 11) {
        candidateMonth = 0;
        candidateYear += 1;
      }
      clampedDay = clampDayToMonth(candidateYear, candidateMonth, dueDay);
      candidateUtc = Date.UTC(candidateYear, candidateMonth, clampedDay);
    }

    const diffDays = Math.round((candidateUtc - todayUtc) / (24 * 60 * 60 * 1000));
    nextDueDateIso = new Date(candidateUtc).toISOString();
    daysUntilDue = diffDays;
    dueSoon = diffDays <= ACCOUNT_LIMITS.DUE_REMINDER_WINDOW_DAYS;

    if (diffDays === 0) {
      dueReminderText = 'Payment due today';
    } else if (diffDays === 1) {
      dueReminderText = 'Payment due tomorrow';
    } else {
      dueReminderText = `Due in ${diffDays} days (${MONTH_SHORT_LABELS[candidateMonth]} ${clampedDay})`;
    }
  }

  return {
    creditLimitMinor: Math.trunc(creditLimit),
    usedMinor,
    availableMinor,
    utilizationPercent,
    status,
    billingDay,
    dueDay,
    nextDueDateIso,
    daysUntilDue,
    dueSoon,
    dueReminderText,
  };
}

/**
 * Computes net worth, assets, liabilities, and aggregate credit utilization across accounts.
 */
export function computeNetWorthSummary(
  accounts: ReadonlyArray<{
    type: AccountType;
    currentBalance: number;
    creditLimit: number | null;
    isArchived: boolean;
  }>,
): NetWorthSummary {
  let totalAssetsMinor = 0;
  let totalLiabilitiesMinor = 0;
  let totalCreditLimitMinor = 0;
  let totalCreditUsedMinor = 0;
  let activeAccountsCount = 0;
  let archivedAccountsCount = 0;

  for (const account of accounts) {
    if (account.isArchived) {
      archivedAccountsCount += 1;
      continue;
    }

    activeAccountsCount += 1;
    const balance = Math.trunc(account.currentBalance);
    if (balance >= 0) {
      totalAssetsMinor += balance;
    } else {
      totalLiabilitiesMinor += Math.abs(balance);
    }

    if (account.type === 'credit_card' && account.creditLimit && account.creditLimit > 0) {
      totalCreditLimitMinor += Math.trunc(account.creditLimit);
      if (balance < 0) {
        totalCreditUsedMinor += Math.abs(balance);
      }
    }
  }

  const netWorthMinor = totalAssetsMinor - totalLiabilitiesMinor;
  const creditUtilizationPercent =
    totalCreditLimitMinor > 0
      ? Math.round((totalCreditUsedMinor / totalCreditLimitMinor) * 1000) / 10
      : 0;

  return {
    netWorthMinor,
    totalAssetsMinor,
    totalLiabilitiesMinor,
    totalCreditLimitMinor,
    totalCreditUsedMinor,
    creditUtilizationPercent,
    activeAccountsCount,
    archivedAccountsCount,
  };
}

/**
 * Derives expected account balance strictly in integer minor units from opening balance,
 * transactions, transfers (with fees), and explicit balance adjustment audit entries.
 */
export function computeReconciliationBreakdown(params: {
  accountId: string;
  openingBalanceMinor: number;
  storedBalanceMinor: number;
  transactionDeltaMinor: number;
  transferInMinor: number;
  transferOutMinor: number;
  transferFeesMinor: number;
  adjustmentDeltaMinor: number;
  appliedFix?: boolean;
}): ReconciliationResult {
  const opening = Math.trunc(params.openingBalanceMinor);
  const txDelta = Math.trunc(params.transactionDeltaMinor);
  const tIn = Math.trunc(params.transferInMinor);
  const tOut = Math.trunc(params.transferOutMinor);
  const tFees = Math.trunc(params.transferFeesMinor);
  const adjDelta = Math.trunc(params.adjustmentDeltaMinor);

  const derivedBalanceMinor = opening + txDelta + tIn - tOut - tFees + adjDelta;
  const stored = Math.trunc(params.storedBalanceMinor);
  const discrepancyMinor = derivedBalanceMinor - stored;

  return {
    accountId: params.accountId,
    openingBalanceMinor: opening,
    transactionDeltaMinor: txDelta,
    transferInMinor: tIn,
    transferOutMinor: tOut,
    transferFeesMinor: tFees,
    adjustmentDeltaMinor: adjDelta,
    derivedBalanceMinor,
    storedBalanceMinor: stored,
    discrepancyMinor,
    isReconciled: discrepancyMinor === 0,
    appliedFix: Boolean(params.appliedFix),
  };
}

export interface MonthlyNetFlowEntry {
  inflowMinor: number;
  outflowMinor: number;
  netDeltaMinor: number;
}

/**
 * Builds a 6-month chronological balance trend by walking backward from the current balance
 * using real per-month inflows, outflows, transfers, and adjustments.
 */
export function buildMonthlyBalanceTrend(params: {
  currentBalanceMinor: number;
  monthlyFlows: ReadonlyMap<string, MonthlyNetFlowEntry>;
  months?: number;
  now?: Date;
}): BalanceTrendPoint[] {
  const { currentBalanceMinor, monthlyFlows, months = 6, now = new Date() } = params;
  const monthKeys: Array<{ key: string; label: string }> = [];

  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = MONTH_SHORT_LABELS[date.getUTCMonth()];
    monthKeys.push({ key, label });
  }

  // Walk backward from end of latest month to compute each month's closing balance
  const closingBalances = new Array<number>(monthKeys.length).fill(Math.trunc(currentBalanceMinor));
  let running = Math.trunc(currentBalanceMinor);

  for (let i = monthKeys.length - 1; i >= 0; i -= 1) {
    closingBalances[i] = running;
    const flow = monthlyFlows.get(monthKeys[i].key);
    if (flow) {
      running -= Math.trunc(flow.netDeltaMinor);
    }
  }

  return monthKeys.map((item, index) => {
    const flow = monthlyFlows.get(item.key);
    return {
      monthKey: item.key,
      label: item.label,
      balanceMinor: closingBalances[index],
      inflowMinor: Math.trunc(flow?.inflowMinor ?? 0),
      outflowMinor: Math.trunc(flow?.outflowMinor ?? 0),
    };
  });
}
