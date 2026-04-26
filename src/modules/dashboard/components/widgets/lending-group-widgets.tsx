'use client';

import { AlertCircle, HandCoins, Users } from 'lucide-react';
import { AmountText } from '@/components/common/amount-text';
import { EmptyState } from '@/components/common/empty-state';
import type { CurrencyCode } from '@/constants/currencies';
import { formatMoney } from '@/lib/money';
import type {
  GroupExpensesSnapshotDTO,
  LendingSnapshotDTO,
} from '@/modules/dashboard/schema';

export function LendingSnapshotWidget({
  data,
  currency,
}: {
  data: LendingSnapshotDTO;
  currency: CurrencyCode;
}) {
  if (data.activeCount === 0 && data.willReceiveMinor === 0 && data.youOweMinor === 0) {
    return (
      <EmptyState
        illustration="lendingHandshake"
        illustrationTone="info"
        title="No active lending or loans"
        description="Personal IOUs, loans, and overdue reminders will summarize here once recorded."
        className="py-6"
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 pb-3 border-b border-line">
        <div>
          <p className="text-xs text-fg-muted">You will receive</p>
          <AmountText
            amountMinor={data.willReceiveMinor}
            currency={currency}
            kind="income"
            className="text-lg font-semibold mt-0.5 block"
          />
        </div>
        <div>
          <p className="text-xs text-fg-muted">You owe</p>
          <AmountText
            amountMinor={data.youOweMinor}
            currency={currency}
            kind="expense"
            className="text-lg font-semibold mt-0.5 block"
          />
        </div>
      </div>

      {data.overdueItems.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-medium text-loss inline-flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            {data.overdueCount} overdue item(s)
          </p>
          <ul className="divide-y divide-line/60 text-xs">
            {data.overdueItems.map((item) => (
              <li key={item.id} className="py-2 flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-fg">
                  {item.counterparty}{' '}
                  <span className="text-fg-muted">
                    · {item.direction === 'lent' ? 'Receivable' : 'Payable'} · {item.daysOverdue}d overdue
                  </span>
                </span>
                <span className="font-semibold text-loss tabular-nums shrink-0">
                  {formatMoney(item.remainingMinor, { currency })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-xs text-fg-muted">
          {data.activeCount} active record(s) · No overdue balances.
        </p>
      )}
    </div>
  );
}

export function GroupExpensesWidget({
  data,
  currency,
}: {
  data: GroupExpensesSnapshotDTO;
  currency: CurrencyCode;
}) {
  if (data.unsettledCount === 0 && data.youOweMinor === 0 && data.owedToYouMinor === 0) {
    return (
      <EmptyState
        illustration="groupSplit"
        illustrationTone="gain"
        title="All group splits settled"
        description="Shared trip, household, and dinner balances appear here when split expenses are active."
        className="py-6"
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 pb-3 border-b border-line">
        <div>
          <p className="text-xs text-fg-muted">Owed to you</p>
          <AmountText
            amountMinor={data.owedToYouMinor}
            currency={currency}
            kind="income"
            className="text-lg font-semibold mt-0.5 block"
          />
        </div>
        <div>
          <p className="text-xs text-fg-muted">You owe</p>
          <AmountText
            amountMinor={data.youOweMinor}
            currency={currency}
            kind="expense"
            className="text-lg font-semibold mt-0.5 block"
          />
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-fg-muted">
          Net split position · {data.unsettledCount} unsettled across {Math.max(1, data.groupCount)}{' '}
          group(s)
        </span>
        <AmountText
          amountMinor={Math.abs(data.netBalanceMinor)}
          currency={currency}
          kind={data.netBalanceMinor >= 0 ? 'income' : 'expense'}
          showSign
          className="font-semibold"
        />
      </div>
    </div>
  );
}
