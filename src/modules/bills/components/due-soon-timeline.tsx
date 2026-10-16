'use client';

import { AlertTriangle, CalendarClock, CheckCircle2 } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { AmountText } from '@/components/common/amount-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { BILL_TYPE_META } from '@/constants/bills';
import { SMOOTH_EASE } from '@/lib/motion';
import { cn } from '@/lib/utils';
import type { BillsListResponseDTO } from '../schema';

export interface DueSoonTimelineProps {
  items: BillsListResponseDTO['dueTimeline'];
  onSelectBill: (billId: string) => void;
  onQuickPay: (billId: string) => void;
}

export function DueSoonTimeline({ items, onSelectBill, onQuickPay }: DueSoonTimelineProps) {
  const prefersReducedMotion = useReducedMotion();

  if (items.length === 0) return null;

  return (
    <Card className="p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-fg flex items-center gap-1.5">
            <CalendarClock className="h-4 w-4 text-accent" />
            Due-soon timeline (next 30 days)
          </h2>
          <p className="text-xs text-fg-muted mt-0.5">
            Chronological view of overdue and approaching payments
          </p>
        </div>
        <span className="text-xs text-fg-muted tabular-nums shrink-0">
          {items.length} upcoming
        </span>
      </div>

      <div className="flex gap-3 overflow-x-auto pb-1.5 -mx-1 px-1 snap-x">
        {items.map((item, idx) => {
          const isOverdue = item.daysUntilDue < 0;
          const isDueToday = item.daysUntilDue === 0;
          const isSoon = item.daysUntilDue > 0 && item.daysUntilDue <= 3;

          return (
            <motion.div
              key={`${item.billId}-${item.dueDate}`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: Math.min(idx * 0.03, 0.2), ease: SMOOTH_EASE }}
              className={cn(
                'snap-start shrink-0 w-60 rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors',
                isOverdue
                  ? 'border-loss/40 bg-loss-soft/30'
                  : isDueToday || isSoon
                    ? 'border-warning/35 bg-surface-subtle'
                    : 'border-line bg-surface-subtle/60 hover:border-line-strong',
              )}
            >
              <button
                type="button"
                onClick={() => onSelectBill(item.billId)}
                className="text-left space-y-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={cn(
                      'font-semibold inline-flex items-center gap-1 tabular-nums',
                      isOverdue
                        ? 'text-loss'
                        : isDueToday || isSoon
                          ? 'text-warning'
                          : 'text-fg-muted',
                    )}
                  >
                    {isOverdue ? <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> : null}
                    {isOverdue
                      ? `${Math.abs(item.daysUntilDue)}d overdue`
                      : isDueToday
                        ? 'Due today'
                        : `In ${item.daysUntilDue}d`}
                  </span>
                  <span className="text-fg-muted tabular-nums">{item.dueDate.slice(5, 10)}</span>
                </div>

                <p className="text-sm font-semibold text-fg truncate">{item.name}</p>
                <p className="text-xs text-fg-muted truncate">
                  {BILL_TYPE_META[item.type].shortLabel}
                  {item.provider ? ` · ${item.provider}` : ''}
                  {item.autoPay ? ' · Auto-pay' : ''}
                </p>
              </button>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-line/70">
                <AmountText
                  amountMinor={item.amount}
                  currency={item.currency}
                  kind="expense"
                  className="text-sm font-semibold"
                />
                <Button
                  type="button"
                  variant={isOverdue ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => onQuickPay(item.billId)}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                  Pay
                </Button>
              </div>
            </motion.div>
          );
        })}
      </div>
    </Card>
  );
}
