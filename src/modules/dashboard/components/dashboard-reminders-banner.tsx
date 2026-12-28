'use client';

import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  FileSpreadsheet,
  HandCoins,
  PiggyBank,
  Plus,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { API_ROUTES, ROUTES } from '@/constants/routes';
import { http } from '@/lib/http';
import { formatMoney } from '@/lib/money';
import type { RemindersSnapshotDTO } from '@/modules/notifications/reminders';

/**
 * Compact Dashboard bar surfacing live Low Balance, Budget Crossed, and
 * Google Sheets Monthly Sync Left reminders alongside one-click Quick Add shortcuts.
 */
export function DashboardRemindersBanner() {
  const remindersQuery = useQuery({
    queryKey: ['notifications', 'reminders'],
    queryFn: async () => {
      const res = await http.get<RemindersSnapshotDTO>(API_ROUTES.NOTIFICATIONS_REMINDERS);
      return res.data;
    },
    staleTime: 60_000,
  });

  const snap = remindersQuery.data;
  const hasAlerts =
    Boolean(snap) &&
    (snap!.lowBalanceAccounts.length > 0 ||
      snap!.budgetAlerts.length > 0 ||
      snap!.googleSyncMonthly.needsReminder);

  return (
    <div className="space-y-3">
      {/* Quick Add Bar (Expense / Income / Investment / Loan) */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs font-medium text-fg-muted">Quick add:</span>
        <Link
          href={`${ROUTES.EXPENSES}?add=true`}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-medium text-fg transition-colors hover:border-loss/40 hover:bg-loss-soft/15"
        >
          <Plus className="h-3.5 w-3.5 text-loss" aria-hidden="true" />
          Expense
        </Link>
        <Link
          href={`${ROUTES.INCOME}?add=true`}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-medium text-fg transition-colors hover:border-gain/40 hover:bg-gain-soft/15"
        >
          <Plus className="h-3.5 w-3.5 text-gain" aria-hidden="true" />
          Income
        </Link>
        <Link
          href={ROUTES.INVESTMENTS}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-medium text-fg transition-colors hover:border-accent/40 hover:bg-accent-soft/15"
        >
          <TrendingUp className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          Investment
        </Link>
        <Link
          href={`${ROUTES.LOANS}?add=true`}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-medium text-fg transition-colors hover:border-warning/40 hover:bg-warning-soft/15"
        >
          <HandCoins className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
          Lending
        </Link>
      </div>

      {/* Live Smart Reminder Pills */}
      {hasAlerts && snap ? (
        <div className="flex flex-wrap items-center gap-2">
          {snap.lowBalanceAccounts.length > 0 ? (
            <Link
              href={ROUTES.ACCOUNTS}
              className="inline-flex items-center gap-1.5 rounded-xl border border-warning/40 bg-warning-soft/15 px-3 py-1.5 text-xs font-medium text-warning transition-colors hover:bg-warning-soft/25"
            >
              <Wallet className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Low balance: {snap.lowBalanceAccounts[0].accountName} (
                {formatMoney(snap.lowBalanceAccounts[0].currentBalanceMinor, {
                  currency: snap.lowBalanceAccounts[0].currency,
                })}
                )
                {snap.lowBalanceAccounts.length > 1
                  ? ` +${snap.lowBalanceAccounts.length - 1} more`
                  : ''}
              </span>
            </Link>
          ) : null}

          {snap.budgetAlerts.length > 0 ? (
            <Link
              href={ROUTES.BUDGETS}
              className="inline-flex items-center gap-1.5 rounded-xl border border-loss/40 bg-loss-soft/15 px-3 py-1.5 text-xs font-medium text-loss transition-colors hover:bg-loss-soft/25"
            >
              <PiggyBank className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                <AlertTriangle className="mr-1 inline h-3 w-3" aria-hidden="true" />
                {snap.budgetAlerts.length} budget alert
                {snap.budgetAlerts.length === 1 ? '' : 's'} ({snap.budgetAlerts[0].label}:{' '}
                {snap.budgetAlerts[0].percentUsed}%)
              </span>
            </Link>
          ) : null}

          {snap.googleSyncMonthly.needsReminder ? (
            <Link
              href={ROUTES.IMPORT_EXPORT}
              className="inline-flex items-center gap-1.5 rounded-xl border border-accent/35 bg-accent-soft/15 px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent-soft/25"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Google Sheets: {snap.googleSyncMonthly.monthlySyncRemaining} sync
                {snap.googleSyncMonthly.monthlySyncRemaining === 1 ? '' : 's'} left this month (
                {snap.googleSyncMonthly.daysLeftInMonth}d left)
              </span>
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
