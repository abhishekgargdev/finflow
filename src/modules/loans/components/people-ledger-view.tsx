'use client';

import { ArrowRight, Mail, Phone } from 'lucide-react';
import { AmountText } from '@/components/common/amount-text';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { formatMoney } from '@/lib/money';
import type { PersonLedgerDTO } from '@/modules/loans/schema';

export interface PeopleLedgerViewProps {
  people: readonly PersonLedgerDTO[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  onSelectPerson: (personName: string) => void;
}

/**
 * Per-person lending & borrowing ledger summarizing total lent, total borrowed,
 * and net open balance with each counterparty.
 */
export function PeopleLedgerView({
  people,
  isLoading,
  isError,
  onRetry,
  onSelectPerson,
}: PeopleLedgerViewProps) {
  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, idx) => (
          <Skeleton key={idx} className="h-20 rounded-2xl" />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <ErrorState
        title="Could not load per-person ledger"
        message="Unable to aggregate counterparty balances right now."
        onRetry={onRetry}
      />
    );
  }

  if (people.length === 0) {
    return (
      <EmptyState
        illustration="lendingHandshake"
        illustrationTone="info"
        title="No counterparties yet"
        description="Add a lent or borrowed record to automatically track net balances per person."
      />
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-surface-muted/40 text-xs text-fg-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Person / Counterparty</th>
              <th className="px-4 py-3 font-medium text-right">Total Lent</th>
              <th className="px-4 py-3 font-medium text-right">Total Borrowed</th>
              <th className="px-4 py-3 font-medium text-right">Net Open Balance</th>
              <th className="px-4 py-3 font-medium text-right">Loans</th>
              <th className="px-4 py-3 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {people.map((person) => (
              <tr
                key={person.key}
                className="hover:bg-surface-muted/30 transition-colors cursor-pointer"
                onClick={() => onSelectPerson(person.name)}
              >
                <td className="px-4 py-3.5">
                  <div className="font-medium text-fg">{person.name}</div>
                  <div className="flex items-center gap-3 text-xs text-fg-muted mt-0.5">
                    {person.phone ? (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3 w-3" aria-hidden="true" />
                        {person.phone}
                      </span>
                    ) : null}
                    {person.email ? (
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3 w-3" aria-hidden="true" />
                        {person.email}
                      </span>
                    ) : null}
                    {!person.phone && !person.email ? <span>No contact saved</span> : null}
                  </div>
                </td>
                <td className="px-4 py-3.5 text-right">
                  <div className="font-medium text-fg">
                    {formatMoney(person.totalLentMinor, { currency: person.currency })}
                  </div>
                  <div className="text-[11px] text-fg-muted">
                    Open: {formatMoney(person.lentOutstandingMinor, { currency: person.currency })}
                  </div>
                </td>
                <td className="px-4 py-3.5 text-right">
                  <div className="font-medium text-fg">
                    {formatMoney(person.totalBorrowedMinor, { currency: person.currency })}
                  </div>
                  <div className="text-[11px] text-fg-muted">
                    Open: {formatMoney(person.borrowedOutstandingMinor, { currency: person.currency })}
                  </div>
                </td>
                <td className="px-4 py-3.5 text-right">
                  <AmountText
                    minorUnits={person.netBalanceMinor}
                    currency={person.currency}
                    showSign
                    className="font-semibold"
                  />
                  <div className="text-[11px] text-fg-muted">
                    {person.netBalanceMinor > 0
                      ? 'Owes you'
                      : person.netBalanceMinor < 0
                        ? 'You owe'
                        : 'Settled'}
                  </div>
                </td>
                <td className="px-4 py-3.5 text-right text-xs text-fg-secondary">
                  <span>{person.activeLoansCount} open</span>
                  {person.overdueCount > 0 ? (
                    <span className="text-loss font-medium"> · {person.overdueCount} overdue</span>
                  ) : null}
                </td>
                <td className="px-4 py-3.5 text-right">
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-accent">
                    <span>View</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Card List */}
      <div className="md:hidden divide-y divide-line">
        {people.map((person) => (
          <button
            key={person.key}
            type="button"
            onClick={() => onSelectPerson(person.name)}
            className="w-full text-left p-4 space-y-2.5 hover:bg-surface-muted/30 transition-colors"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-sm text-fg">{person.name}</p>
                <p className="text-xs text-fg-muted">
                  {person.activeLoansCount} open · {person.loanCount} total
                  {person.overdueCount > 0 ? ` · ${person.overdueCount} overdue` : ''}
                </p>
              </div>
              <div className="text-right tabular-nums">
                <AmountText
                  minorUnits={person.netBalanceMinor}
                  currency={person.currency}
                  showSign
                  className="text-sm font-semibold"
                />
                <p className="text-[11px] text-fg-muted">
                  {person.netBalanceMinor > 0
                    ? 'Owes you'
                    : person.netBalanceMinor < 0
                      ? 'You owe'
                      : 'Settled'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs tabular-nums pt-1 border-t border-line/60">
              <div>
                <span className="text-fg-muted">Lent: </span>
                <span className="font-medium text-fg">
                  {formatMoney(person.totalLentMinor, { currency: person.currency })}
                </span>
              </div>
              <div className="text-right">
                <span className="text-fg-muted">Borrowed: </span>
                <span className="font-medium text-fg">
                  {formatMoney(person.totalBorrowedMinor, { currency: person.currency })}
                </span>
              </div>
            </div>
          </button>
        ))}
      </div>
    </Card>
  );
}
