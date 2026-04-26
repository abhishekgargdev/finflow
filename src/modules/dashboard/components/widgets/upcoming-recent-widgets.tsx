'use client';

import Link from 'next/link';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarClock,
  CreditCard,
  Landmark,
  Receipt,
  Repeat,
} from 'lucide-react';
import { AmountText } from '@/components/common/amount-text';
import { EmptyState } from '@/components/common/empty-state';
import type { CurrencyCode } from '@/constants/currencies';
import { ROUTES } from '@/constants/routes';
import { formatDate } from '@/lib/date';
import { formatMoney } from '@/lib/money';
import type {
  RecentTransactionItemDTO,
  UpcomingBillItemDTO,
} from '@/modules/dashboard/schema';

export function UpcomingBillsWidget({
  items,
  totalDueMinor,
  currency,
}: {
  items: readonly UpcomingBillItemDTO[];
  totalDueMinor: number;
  currency: CurrencyCode;
}) {
  if (items.length === 0) {
    return (
      <EmptyState
        illustration="calendarBills"
        illustrationTone="info"
        title="No dues in the next 30 days"
        description="Recurring subscriptions, EMIs, and credit card statement dues will appear here."
        className="py-8"
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs pb-2 border-b border-line tabular-nums">
        <span className="text-fg-muted">30-day scheduled outflow</span>
        <span className="font-semibold text-fg">
          {formatMoney(totalDueMinor, { currency })}
        </span>
      </div>

      <ul className="divide-y divide-line/60">
        {items.slice(0, 6).map((item) => {
          const Icon =
            item.kind === 'credit_card_due'
              ? CreditCard
              : item.kind === 'emi'
                ? Landmark
                : Repeat;

          return (
            <li key={item.id} className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-8 w-8 rounded-lg bg-surface-subtle text-accent flex items-center justify-center shrink-0">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-fg truncate">{item.title}</p>
                  <p className="text-[11px] text-fg-muted truncate">
                    {formatDate(item.dueDate, { style: 'short' })} ·{' '}
                    {item.daysUntilDue === 0
                      ? 'Due today'
                      : item.daysUntilDue === 1
                        ? 'Due tomorrow'
                        : `In ${item.daysUntilDue}d`}
                  </p>
                </div>
              </div>
              <AmountText
                amountMinor={item.amountMinor}
                currency={currency}
                kind="expense"
                className="text-xs font-semibold shrink-0"
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function RecentTransactionsWidget({
  items,
}: {
  items: readonly RecentTransactionItemDTO[];
}) {
  if (items.length === 0) {
    return (
      <EmptyState
        illustration="expense"
        illustrationTone="accent"
        title="No recent transactions"
        description="Log your first income, expense, or account transfer to populate the live feed."
        className="py-8"
      />
    );
  }

  return (
    <div className="space-y-3">
      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-line text-xs font-medium text-fg-muted">
              <th className="py-2.5 pr-3">Date</th>
              <th className="py-2.5 px-3">Description</th>
              <th className="py-2.5 px-3">Category</th>
              <th className="py-2.5 px-3">Account</th>
              <th className="py-2.5 pl-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/60 text-sm">
            {items.map((tx) => {
              const Icon =
                tx.kind === 'income'
                  ? ArrowDownLeft
                  : tx.kind === 'transfer'
                    ? ArrowLeftRight
                    : ArrowUpRight;

              return (
                <tr key={`${tx.kind}:${tx.id}`} className="hover:bg-surface-subtle/40 transition-colors">
                  <td className="py-2.5 pr-3 text-xs text-fg-secondary tabular-nums whitespace-nowrap">
                    {formatDate(tx.date, { style: 'medium' })}
                  </td>
                  <td className="py-2.5 px-3 max-w-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon
                        className={
                          tx.kind === 'income'
                            ? 'h-3.5 w-3.5 text-gain shrink-0'
                            : tx.kind === 'transfer'
                              ? 'h-3.5 w-3.5 text-accent shrink-0'
                              : 'h-3.5 w-3.5 text-loss shrink-0'
                        }
                        aria-hidden="true"
                      />
                      <span className="font-medium text-fg truncate">{tx.title}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-xs text-fg-secondary whitespace-nowrap">
                    {tx.categoryName}
                  </td>
                  <td className="py-2.5 px-3 text-xs text-fg-muted whitespace-nowrap">
                    {tx.accountName}
                  </td>
                  <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                    <AmountText
                      amountMinor={tx.amountMinor}
                      currency={tx.currency}
                      kind={
                        tx.kind === 'income'
                          ? 'income'
                          : tx.kind === 'expense'
                            ? 'expense'
                            : 'neutral'
                      }
                      showSign={tx.kind !== 'transfer'}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile List */}
      <ul className="md:hidden divide-y divide-line/60">
        {items.map((tx) => (
          <li key={`${tx.kind}:${tx.id}`} className="py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-fg truncate">{tx.title}</p>
              <p className="text-xs text-fg-muted truncate">
                {formatDate(tx.date, { style: 'short' })} · {tx.categoryName} · {tx.accountName}
              </p>
            </div>
            <AmountText
              amountMinor={tx.amountMinor}
              currency={tx.currency}
              kind={
                tx.kind === 'income'
                  ? 'income'
                  : tx.kind === 'expense'
                    ? 'expense'
                    : 'neutral'
              }
              showSign={tx.kind !== 'transfer'}
              className="text-sm font-semibold shrink-0"
            />
          </li>
        ))}
      </ul>

      <div className="flex items-center justify-end gap-4 pt-1 text-xs">
        <Link href={ROUTES.EXPENSES} className="text-accent hover:underline">
          All Expenses
        </Link>
        <Link href={ROUTES.INCOME} className="text-accent hover:underline">
          All Income
        </Link>
      </div>
    </div>
  );
}
