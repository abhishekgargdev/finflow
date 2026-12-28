import type { CurrencyCode } from '@/constants/currencies';
import {
  LOAN_EMI_PERIODS_PER_YEAR,
  type LoanDirection,
  type LoanEmiFrequency,
  type LoanInterestType,
  type LoanPaymentType,
  type LoanStatus,
} from '@/constants/loans';
import type { AmortizationInstallmentDTO, PersonLedgerDTO } from '@/modules/loans/schema';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Normalizes a counterparty name for deterministic per-person ledger grouping.
 */
export function normalizeCounterpartyKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Advances a UTC date by one installment period (clamping end-of-month days safely).
 */
export function addInstallmentPeriod(
  startDate: Date,
  frequency: LoanEmiFrequency,
  steps: number,
): Date {
  const base = new Date(startDate.getTime());
  if (steps <= 0) return base;

  if (frequency === 'weekly') {
    return new Date(base.getTime() + steps * 7 * DAY_MS);
  }
  if (frequency === 'biweekly') {
    return new Date(base.getTime() + steps * 14 * DAY_MS);
  }

  const monthsToAdd = frequency === 'quarterly' ? steps * 3 : steps;
  const year = base.getUTCFullYear();
  const month = base.getUTCMonth();
  const day = base.getUTCDate();

  const targetMonthIndex = month + monthsToAdd;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();

  return new Date(
    Date.UTC(
      targetYear,
      normalizedMonth,
      Math.min(day, lastDayOfTargetMonth),
      base.getUTCHours(),
      base.getUTCMinutes(),
      base.getUTCSeconds(),
    ),
  );
}

/**
 * Computes accrued interest in integer minor units from startDate up to asOfDate.
 * - `none`: always 0
 * - `simple`: round(P * r * (days / 365))
 * - `compound`: monthly compounding round(P * ((1 + r/12)^months - 1))
 */
export function calculateAccruedInterestMinor(params: {
  principalMinor: number;
  interestType: LoanInterestType;
  annualRatePercent: number;
  startDate: Date;
  asOfDate?: Date;
}): number {
  const principal = Math.max(0, Math.trunc(params.principalMinor));
  const rate = Math.max(0, params.annualRatePercent);
  if (principal === 0 || rate === 0 || params.interestType === 'none') {
    return 0;
  }

  const asOf = params.asOfDate ?? new Date();
  const elapsedMs = Math.max(0, asOf.getTime() - params.startDate.getTime());
  if (elapsedMs === 0) return 0;

  const elapsedDays = elapsedMs / DAY_MS;
  const annualRateDecimal = rate / 100;

  if (params.interestType === 'simple') {
    return Math.max(0, Math.round(principal * annualRateDecimal * (elapsedDays / 365)));
  }

  // Monthly compounding over exact fractional months elapsed
  const elapsedMonths = elapsedDays / 30.4375;
  const monthlyRate = annualRateDecimal / 12;
  const compounded = principal * (Math.pow(1 + monthlyRate, elapsedMonths) - 1);
  return Math.max(0, Math.round(compounded));
}

/**
 * Calculates the standard fixed EMI installment in integer minor units.
 * Supports weekly, biweekly, monthly, and quarterly repayment frequencies.
 */
export function calculateEmiMinor(params: {
  principalMinor: number;
  annualRatePercent: number;
  totalInstallments: number;
  frequency?: LoanEmiFrequency;
}): number {
  const principal = Math.max(0, Math.trunc(params.principalMinor));
  const n = Math.max(1, Math.trunc(params.totalInstallments));
  const frequency = params.frequency ?? 'monthly';
  if (principal === 0) return 0;

  const periodsPerYear = LOAN_EMI_PERIODS_PER_YEAR[frequency];
  const r = Math.max(0, params.annualRatePercent) / 100 / periodsPerYear;

  if (r === 0) {
    return Math.ceil(principal / n);
  }

  const factor = Math.pow(1 + r, n);
  const emi = (principal * r * factor) / (factor - 1);
  return Math.max(1, Math.round(emi));
}

/**
 * Generates an exact minor-unit amortization schedule for an EMI loan.
 * Clamps the final installment so closingBalanceMinor reaches 0 without rounding drift.
 */
export function generateAmortizationSchedule(params: {
  principalMinor: number;
  annualRatePercent: number;
  totalInstallments: number;
  frequency: LoanEmiFrequency;
  startDate: Date;
  customEmiMinor?: number | null;
  totalPaidMinor?: number;
  asOfDate?: Date;
}): {
  emiMinor: number;
  totalInterestMinor: number;
  totalPayableMinor: number;
  installments: AmortizationInstallmentDTO[];
} {
  const principal = Math.max(0, Math.trunc(params.principalMinor));
  const n = Math.max(1, Math.trunc(params.totalInstallments));
  const periodsPerYear = LOAN_EMI_PERIODS_PER_YEAR[params.frequency];
  const r = Math.max(0, params.annualRatePercent) / 100 / periodsPerYear;
  const computedEmi = calculateEmiMinor({
    principalMinor: principal,
    annualRatePercent: params.annualRatePercent,
    totalInstallments: n,
    frequency: params.frequency,
  });
  const emiMinor =
    params.customEmiMinor && params.customEmiMinor > 0
      ? Math.trunc(params.customEmiMinor)
      : computedEmi;

  const asOf = params.asOfDate ?? new Date();
  let remainingBalance = principal;
  let paidPool = Math.max(0, Math.trunc(params.totalPaidMinor ?? 0));
  let totalInterestMinor = 0;
  let totalPayableMinor = 0;

  const installments: AmortizationInstallmentDTO[] = [];

  for (let i = 1; i <= n; i += 1) {
    const dueDate = addInstallmentPeriod(params.startDate, params.frequency, i);
    const interestMinor = r > 0 ? Math.round(remainingBalance * r) : 0;
    const isLast = i === n;

    let principalComponent = isLast
      ? remainingBalance
      : Math.min(remainingBalance, Math.max(0, emiMinor - interestMinor));

    // Guard when custom EMI is smaller than periodic interest on non-final rows
    if (!isLast && emiMinor < interestMinor) {
      principalComponent = 0;
    }

    const rowEmi = principalComponent + interestMinor;
    remainingBalance = Math.max(0, remainingBalance - principalComponent);
    totalInterestMinor += interestMinor;
    totalPayableMinor += rowEmi;

    let status: AmortizationInstallmentDTO['status'];
    if (paidPool >= rowEmi) {
      paidPool -= rowEmi;
      status = 'paid';
    } else if (paidPool > 0) {
      paidPool = 0;
      status = dueDate.getTime() < asOf.getTime() ? 'overdue' : 'partial';
    } else {
      status = dueDate.getTime() < asOf.getTime() ? 'overdue' : 'upcoming';
    }

    installments.push({
      installmentNo: i,
      dueDate: dueDate.toISOString(),
      emiMinor: rowEmi,
      principalComponentMinor: principalComponent,
      interestComponentMinor: interestMinor,
      closingBalanceMinor: remainingBalance,
      status,
    });

    if (remainingBalance === 0 && !isLast) {
      break;
    }
  }

  return {
    emiMinor,
    totalInterestMinor,
    totalPayableMinor,
    installments,
  };
}

export interface LoanCalculationInput {
  principal: number;
  interestType: LoanInterestType;
  interestRate: number;
  startDate: Date;
  dueDate: Date | null;
  status: LoanStatus;
  emi: {
    amount: number;
    frequency: LoanEmiFrequency;
    totalInstallments: number;
  } | null;
}

export interface LoanPaymentCalculationInput {
  amount: number;
  type: LoanPaymentType;
  date: Date;
}

export interface ComputedLoanMetrics {
  accruedInterestMinor: number;
  totalPayableMinor: number;
  paidPrincipalMinor: number;
  paidInterestMinor: number;
  totalPaidMinor: number;
  outstandingMinor: number;
  repaidPercent: number;
  derivedStatus: LoanStatus;
  daysOverdue: number;
  nextDueDate: Date | null;
  amortizationSchedule: AmortizationInstallmentDTO[];
}

/**
 * Computes live outstanding balance, interest, repayment %, status, and EMI schedule for a loan.
 */
export function computeLoanMetrics(
  loan: LoanCalculationInput,
  payments: readonly LoanPaymentCalculationInput[],
  asOfDate: Date = new Date(),
): ComputedLoanMetrics {
  const principal = Math.max(0, Math.trunc(loan.principal));

  let paidPrincipalMinor = 0;
  let paidInterestMinor = 0;
  let totalPaidMinor = 0;

  for (const p of payments) {
    const amt = Math.max(0, Math.trunc(p.amount));
    totalPaidMinor += amt;
    if (p.type === 'interest') {
      paidInterestMinor += amt;
    } else {
      paidPrincipalMinor += amt;
    }
  }

  let accruedInterestMinor = 0;
  let totalPayableMinor = principal;
  let amortizationSchedule: AmortizationInstallmentDTO[] = [];
  let nextDueDate: Date | null = loan.dueDate;

  if (loan.emi && loan.emi.totalInstallments > 0) {
    const schedule = generateAmortizationSchedule({
      principalMinor: principal,
      annualRatePercent: loan.interestType === 'none' ? 0 : loan.interestRate,
      totalInstallments: loan.emi.totalInstallments,
      frequency: loan.emi.frequency,
      startDate: loan.startDate,
      customEmiMinor: loan.emi.amount > 0 ? loan.emi.amount : null,
      totalPaidMinor,
      asOfDate,
    });
    amortizationSchedule = schedule.installments;
    accruedInterestMinor = schedule.totalInterestMinor;
    totalPayableMinor = schedule.totalPayableMinor;

    const firstUnpaid = schedule.installments.find((row) => row.status !== 'paid');
    if (firstUnpaid) {
      nextDueDate = new Date(firstUnpaid.dueDate);
    } else {
      nextDueDate = null;
    }
  } else {
    // Stop accruing once closed, otherwise accrue through asOfDate (capped by dueDate if desired? No, real-world loans keep accruing until repaid)
    accruedInterestMinor = calculateAccruedInterestMinor({
      principalMinor: principal,
      interestType: loan.interestType,
      annualRatePercent: loan.interestRate,
      startDate: loan.startDate,
      asOfDate,
    });
    totalPayableMinor = principal + accruedInterestMinor;
  }

  const outstandingMinor = Math.max(0, totalPayableMinor - totalPaidMinor);
  const repaidPercent =
    totalPayableMinor > 0
      ? Math.min(100, Math.round((totalPaidMinor / totalPayableMinor) * 1000) / 10)
      : 100;

  let daysOverdue = 0;
  if (outstandingMinor > 0 && nextDueDate && nextDueDate.getTime() < asOfDate.getTime()) {
    daysOverdue = Math.max(1, Math.floor((asOfDate.getTime() - nextDueDate.getTime()) / DAY_MS));
  }

  let derivedStatus: LoanStatus;
  if (outstandingMinor === 0 || loan.status === 'closed') {
    derivedStatus = 'closed';
  } else if (daysOverdue > 0) {
    derivedStatus = 'overdue';
  } else if (totalPaidMinor > 0) {
    derivedStatus = 'partial';
  } else {
    derivedStatus = 'active';
  }

  return {
    accruedInterestMinor,
    totalPayableMinor,
    paidPrincipalMinor,
    paidInterestMinor,
    totalPaidMinor,
    outstandingMinor: derivedStatus === 'closed' ? 0 : outstandingMinor,
    repaidPercent: derivedStatus === 'closed' ? 100 : repaidPercent,
    derivedStatus,
    daysOverdue: derivedStatus === 'closed' ? 0 : daysOverdue,
    nextDueDate: derivedStatus === 'closed' ? null : nextDueDate,
    amortizationSchedule,
  };
}

/**
 * Normalizes EMI outflow to a monthly minor-unit equivalent for summary KPIs.
 */
export function normalizeEmiToMonthlyMinor(
  amountMinor: number,
  frequency: LoanEmiFrequency,
): number {
  const amt = Math.max(0, Math.trunc(amountMinor));
  const periodsPerYear = LOAN_EMI_PERIODS_PER_YEAR[frequency];
  return Math.round((amt * periodsPerYear) / 12);
}

/**
 * Aggregates per-person lending & borrowing ledgers across all loans.
 */
export function aggregatePersonLedgers(
  loans: ReadonlyArray<{
    counterparty: { name: string; phone: string | null; email: string | null };
    direction: LoanDirection;
    principal: number;
    outstandingMinor: number;
    status: LoanStatus;
    currency: CurrencyCode;
  }>,
): PersonLedgerDTO[] {
  const map = new Map<string, PersonLedgerDTO>();

  for (const loan of loans) {
    const key = normalizeCounterpartyKey(loan.counterparty.name);
    if (!key) continue;

    let entry = map.get(key);
    if (!entry) {
      entry = {
        key,
        name: loan.counterparty.name.trim(),
        phone: loan.counterparty.phone,
        email: loan.counterparty.email,
        totalLentMinor: 0,
        lentOutstandingMinor: 0,
        totalBorrowedMinor: 0,
        borrowedOutstandingMinor: 0,
        netBalanceMinor: 0,
        activeLoansCount: 0,
        overdueCount: 0,
        loanCount: 0,
        currency: loan.currency,
      };
      map.set(key, entry);
    }

    if (!entry.phone && loan.counterparty.phone) entry.phone = loan.counterparty.phone;
    if (!entry.email && loan.counterparty.email) entry.email = loan.counterparty.email;

    entry.loanCount += 1;
    if (loan.direction === 'lent') {
      entry.totalLentMinor += Math.trunc(loan.principal);
      entry.lentOutstandingMinor += Math.trunc(loan.outstandingMinor);
    } else {
      entry.totalBorrowedMinor += Math.trunc(loan.principal);
      entry.borrowedOutstandingMinor += Math.trunc(loan.outstandingMinor);
    }

    if (loan.status !== 'closed') {
      entry.activeLoansCount += 1;
    }
    if (loan.status === 'overdue') {
      entry.overdueCount += 1;
    }
    entry.netBalanceMinor = entry.lentOutstandingMinor - entry.borrowedOutstandingMinor;
  }

  return Array.from(map.values()).sort(
    (a, b) =>
      Math.abs(b.netBalanceMinor) - Math.abs(a.netBalanceMinor) || a.name.localeCompare(b.name),
  );
}

/**
 * Builds a safe WhatsApp reminder link (`https://wa.me/...`) with URL-encoded text.
 */
export function buildWhatsAppReminderUrl(params: {
  phone: string | null | undefined;
  counterpartyName: string;
  direction: LoanDirection;
  formattedOutstanding: string;
  dueDateLabel: string | null;
}): string {
  const digits = (params.phone ?? '').replace(/[^\d]/g, '');
  const dueFragment = params.dueDateLabel ? ` (due ${params.dueDateLabel})` : '';
  const message =
    params.direction === 'lent'
      ? `Hi ${params.counterpartyName}, friendly reminder about the pending balance of ${params.formattedOutstanding}${dueFragment}. Let me know once settled!`
      : `Hi ${params.counterpartyName}, quick update regarding my remaining loan balance of ${params.formattedOutstanding}${dueFragment}.`;

  const encoded = encodeURIComponent(message);
  return digits.length >= 7
    ? `https://wa.me/${digits}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export interface MonthlyLoanPendingPoint {
  monthKey: string;
  label: string;
  lentPendingMinor: number;
  borrowedPendingMinor: number;
}

/**
 * Pure helper: computes a month-by-month historical trend of pending `lent` vs `borrowed`
 * principal balances over the trailing `months` months.
 */
export function computeMonthlyLoanPendingTrend(
  loans: ReadonlyArray<{
    id: string;
    direction: LoanDirection;
    principalMinor: number;
    startDate: Date;
  }>,
  payments: ReadonlyArray<{
    loanId: string;
    amountMinor: number;
    date: Date;
  }>,
  months = 12,
  asOf: Date = new Date(),
): MonthlyLoanPendingPoint[] {
  const monthNames = [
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
  ];
  const points: MonthlyLoanPendingPoint[] = [];

  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const endOfMonth = new Date(
      Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth() - offset + 1, 0, 23, 59, 59, 999),
    );
    const monthKey = `${endOfMonth.getUTCFullYear()}-${String(endOfMonth.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = `${monthNames[endOfMonth.getUTCMonth()]} ${String(endOfMonth.getUTCFullYear()).slice(-2)}`;

    const paidByLoanUpToMonth = new Map<string, number>();
    for (const p of payments) {
      if (p.date.getTime() <= endOfMonth.getTime()) {
        paidByLoanUpToMonth.set(
          p.loanId,
          (paidByLoanUpToMonth.get(p.loanId) ?? 0) + Math.trunc(p.amountMinor),
        );
      }
    }

    let lentPendingMinor = 0;
    let borrowedPendingMinor = 0;

    for (const loan of loans) {
      if (loan.startDate.getTime() > endOfMonth.getTime()) continue;
      const paid = paidByLoanUpToMonth.get(loan.id) ?? 0;
      const pending = Math.max(0, Math.trunc(loan.principalMinor) - paid);
      if (loan.direction === 'lent') lentPendingMinor += pending;
      else borrowedPendingMinor += pending;
    }

    points.push({ monthKey, label, lentPendingMinor, borrowedPendingMinor });
  }

  return points;
}

export interface TopCounterpartyItem {
  name: string;
  pendingMinor: number;
}

/**
 * Pure helper: ranks top open counterparties (borrowers for `lent`, lenders for `borrowed`).
 */
export function computeTopCounterparties(
  loans: ReadonlyArray<{
    direction: LoanDirection;
    counterpartyName: string;
    outstandingMinor: number;
  }>,
  direction: LoanDirection,
  limit = 6,
): TopCounterpartyItem[] {
  const byName = new Map<string, { name: string; pendingMinor: number }>();

  for (const loan of loans) {
    if (loan.direction !== direction || loan.outstandingMinor <= 0) continue;
    const key = loan.counterpartyName.trim().toLowerCase();
    const existing = byName.get(key) ?? { name: loan.counterpartyName.trim(), pendingMinor: 0 };
    existing.pendingMinor += Math.trunc(loan.outstandingMinor);
    byName.set(key, existing);
  }

  return Array.from(byName.values())
    .sort((a, b) => b.pendingMinor - a.pendingMinor)
    .slice(0, limit);
}
