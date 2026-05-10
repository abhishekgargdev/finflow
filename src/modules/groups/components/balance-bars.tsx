'use client';

import { motion } from 'motion/react';
import { AmountText } from '@/components/common/amount-text';
import type { CurrencyCode } from '@/constants/currencies';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { MemberBalanceDTO } from '@/modules/groups/schema';

export interface BalanceBarsProps {
  members: readonly MemberBalanceDTO[];
  currency: CurrencyCode;
}

/**
 * Animated diverging horizontal balance bars showing each member's credit (+) or debt (-).
 */
export function BalanceBars({ members, currency }: BalanceBarsProps) {
  const maxMagnitude = Math.max(
    1,
    ...members.map((member) => Math.abs(member.netBalanceMinor)),
  );

  return (
    <ul className="space-y-3.5">
      {members.map((member, index) => {
        const isCredit = member.netBalanceMinor > 0;
        const isDebt = member.netBalanceMinor < 0;
        const ratio = Math.round((Math.abs(member.netBalanceMinor) / maxMagnitude) * 100);

        return (
          <li key={member.memberId} className="space-y-1.5">
            <div className="flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <span className="font-semibold text-fg truncate">{member.name}</span>
                <span className="text-fg-muted ml-2 hidden sm:inline tabular-nums">
                  Paid {formatMoney(member.paidMinor, { currency, hideDecimals: true })} · Share{' '}
                  {formatMoney(member.owedMinor, { currency, hideDecimals: true })}
                </span>
              </div>

              <div className="shrink-0 flex items-center gap-1.5 tabular-nums">
                {member.netBalanceMinor === 0 ? (
                  <span className="text-fg-muted font-medium">Settled</span>
                ) : (
                  <>
                    <span className="text-fg-muted text-[11px]">
                      {isCredit ? 'gets back' : 'owes'}
                    </span>
                    <AmountText
                      amountMinor={Math.abs(member.netBalanceMinor)}
                      currency={currency}
                      kind={isCredit ? 'income' : 'expense'}
                      showSign={false}
                      className="font-semibold"
                    />
                  </>
                )}
              </div>
            </div>

            <div className="h-2.5 w-full rounded-full bg-surface-subtle overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: member.netBalanceMinor === 0 ? '0%' : `${Math.max(5, ratio)}%` }}
                transition={{ duration: 0.55, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] }}
                className={cn(
                  'h-full rounded-full',
                  isCredit ? 'bg-gain' : isDebt ? 'bg-loss' : 'bg-line-strong',
                )}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
