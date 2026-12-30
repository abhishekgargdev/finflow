import type { CurrencyCode } from '@/constants/currencies';
import type { LoanStatus } from '@/constants/loans';
import { normalizeCounterpartyKey } from '@/modules/loans/calculations';
import type { LoanDTO } from '@/modules/loans/schema';

export interface GroupedPersonLoanCard {
  key: string;
  name: string;
  phone: string | null;
  email: string | null;
  currency: CurrencyCode;
  loans: LoanDTO[];
  primaryOpenLoan: LoanDTO | null;
  totalPrincipalMinor: number;
  totalPayableMinor: number;
  totalPaidMinor: number;
  totalOutstandingMinor: number;
  repaidPercent: number;
  openCount: number;
  closedCount: number;
  overallStatus: LoanStatus;
  maxDaysOverdue: number;
  earliestNextDueDate: string | null;
}

const STATUS_PRIORITY: Record<LoanStatus, number> = {
  overdue: 4,
  partial: 3,
  active: 2,
  closed: 1,
};

/**
 * Merges multiple lent entries for the same counterparty (case/whitespace insensitive)
 * within the same currency into a single consolidated person card.
 */
export function groupLoansByPerson(loans: readonly LoanDTO[]): GroupedPersonLoanCard[] {
  const buckets = new Map<string, LoanDTO[]>();

  for (const loan of loans) {
    const normalized = normalizeCounterpartyKey(loan.counterparty.name);
    const key = `${normalized}::${loan.currency}`;
    const list = buckets.get(key);
    if (list) {
      list.push(loan);
    } else {
      buckets.set(key, [loan]);
    }
  }

  const groups: GroupedPersonLoanCard[] = [];

  for (const [key, items] of buckets.entries()) {
    // Sort newest first for display in expanded entry list
    const sorted = [...items].sort(
      (a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime(),
    );

    const openLoans = sorted.filter((l) => l.status !== 'closed');
    // Oldest open loan (or overdue first) acts as default target for quick payment/reminder
    const primaryOpenLoan =
      openLoans.length > 0
        ? [...openLoans].sort((a, b) => {
            if (a.status === 'overdue' && b.status !== 'overdue') return -1;
            if (b.status === 'overdue' && a.status !== 'overdue') return 1;
            return new Date(a.startDate).getTime() - new Date(b.startDate).getTime();
          })[0]
        : null;

    let totalPrincipalMinor = 0;
    let totalPayableMinor = 0;
    let totalPaidMinor = 0;
    let totalOutstandingMinor = 0;
    let overallStatus: LoanStatus = 'closed';
    let maxDaysOverdue = 0;
    let earliestNextDueDate: string | null = null;
    let phone: string | null = null;
    let email: string | null = null;

    for (const loan of sorted) {
      totalPrincipalMinor += loan.principal;
      totalPayableMinor += loan.totalPayableMinor;
      totalPaidMinor += loan.totalPaidMinor;
      totalOutstandingMinor += loan.outstandingMinor;

      if (STATUS_PRIORITY[loan.status] > STATUS_PRIORITY[overallStatus]) {
        overallStatus = loan.status;
      }
      if (loan.daysOverdue > maxDaysOverdue) {
        maxDaysOverdue = loan.daysOverdue;
      }
      if (!phone && loan.counterparty.phone) {
        phone = loan.counterparty.phone;
      }
      if (!email && loan.counterparty.email) {
        email = loan.counterparty.email;
      }
      const due = loan.nextDueDate ?? loan.dueDate;
      if (loan.status !== 'closed' && due) {
        if (
          !earliestNextDueDate ||
          new Date(due).getTime() < new Date(earliestNextDueDate).getTime()
        ) {
          earliestNextDueDate = due;
        }
      }
    }

    const basePayable = Math.max(totalPayableMinor, totalPrincipalMinor);
    const repaidPercent =
      overallStatus === 'closed'
        ? 100
        : basePayable > 0
          ? Math.min(100, Math.round((totalPaidMinor / basePayable) * 100))
          : 0;

    groups.push({
      key,
      name: sorted[0].counterparty.name,
      phone,
      email,
      currency: sorted[0].currency,
      loans: sorted,
      primaryOpenLoan,
      totalPrincipalMinor,
      totalPayableMinor,
      totalPaidMinor,
      totalOutstandingMinor,
      repaidPercent,
      openCount: openLoans.length,
      closedCount: sorted.length - openLoans.length,
      overallStatus,
      maxDaysOverdue,
      earliestNextDueDate,
    });
  }

  // Sort overdue / highest outstanding people first
  return groups.sort((a, b) => {
    const aOpen = a.openCount > 0 ? 1 : 0;
    const bOpen = b.openCount > 0 ? 1 : 0;
    if (aOpen !== bOpen) return bOpen - aOpen;
    if (a.overallStatus === 'overdue' && b.overallStatus !== 'overdue') return -1;
    if (b.overallStatus === 'overdue' && a.overallStatus !== 'overdue') return 1;
    return b.totalOutstandingMinor - a.totalOutstandingMinor;
  });
}
