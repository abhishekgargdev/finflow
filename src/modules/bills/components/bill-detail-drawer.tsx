'use client';

import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Pencil,
  SkipForward,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { AmountText } from '@/components/common/amount-text';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { BILL_FREQUENCY_LABELS, BILL_TYPE_META } from '@/constants/bills';
import { useSkipOrSnoozeBillMutation } from '../hooks';
import type { BillDTO } from '../schema';

export interface BillDetailDrawerProps {
  open: boolean;
  onClose: () => void;
  bill: BillDTO | null;
  onPay: (bill: BillDTO) => void;
  onEdit: (bill: BillDTO) => void;
  onDelete: (bill: BillDTO) => void;
}

export function BillDetailDrawer({
  open,
  onClose,
  bill,
  onPay,
  onEdit,
  onDelete,
}: BillDetailDrawerProps) {
  const skipOrSnooze = useSkipOrSnoozeBillMutation();

  if (!bill) return null;

  const isSafeExternalUrl = bill.url.startsWith('https://') || bill.url.startsWith('http://');

  const handleSnooze = (days: number) => {
    skipOrSnooze.mutate({
      id: bill.id,
      data: {
        action: 'snooze',
        dueDate: bill.nextDueDate ?? undefined,
        snoozeDays: days,
      },
    });
  };

  const handleSkip = () => {
    skipOrSnooze.mutate({
      id: bill.id,
      data: {
        action: 'skip',
        dueDate: bill.nextDueDate ?? undefined,
      },
    });
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={bill.name}
      description={`${BILL_TYPE_META[bill.type].label} · ${BILL_FREQUENCY_LABELS[bill.frequency]}${bill.provider ? ` · ${bill.provider}` : ''}`}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Button type="button" variant="ghost" size="sm" onClick={() => onEdit(bill)}>
              <Pencil className="mr-1.5 h-3.5 w-3.5" />
              Edit
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-loss hover:text-loss"
              onClick={() => onDelete(bill)}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              Delete
            </Button>
          </div>
          {bill.status === 'active' ? (
            <Button type="button" size="sm" onClick={() => onPay(bill)}>
              <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
              Mark paid
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="space-y-6">
        {/* Cost & Next Due Summary */}
        <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
          <div className="rounded-xl border border-line bg-surface-subtle p-3.5">
            <p className="text-xs text-fg-muted">Cycle amount ({bill.amountType})</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">
              <AmountText amountMinor={bill.amount} currency={bill.currency} kind="expense" />
            </p>
            <p className="mt-1 text-xs text-fg-muted tabular-nums">
              <AmountText
                amountMinor={bill.yearlyEquivalentMinor}
                currency={bill.currency}
                kind="neutral"
              />{' '}
              / yr
            </p>
          </div>

          <div className="rounded-xl border border-line bg-surface-subtle p-3.5">
            <p className="text-xs text-fg-muted">Next due date</p>
            <p className="mt-1 text-base font-semibold text-fg tabular-nums">
              {bill.nextDueDate ? bill.nextDueDate.slice(0, 10) : 'No upcoming cycle'}
            </p>
            <p
              className={
                bill.currentCycleStatus === 'overdue'
                  ? 'mt-1 text-xs font-medium text-loss'
                  : 'mt-1 text-xs text-fg-muted'
              }
            >
              {bill.daysUntilDue === null
                ? bill.status
                : bill.daysUntilDue < 0
                  ? `${Math.abs(bill.daysUntilDue)} days overdue`
                  : bill.daysUntilDue === 0
                    ? 'Due today'
                    : `In ${bill.daysUntilDue} days`}
            </p>
          </div>
        </div>

        {/* Quick Snooze / Skip Actions */}
        {bill.status === 'active' && bill.nextDueDate ? (
          <div className="space-y-2">
            <p className="text-xs font-medium text-fg-muted">Cycle actions</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={skipOrSnooze.isPending}
                onClick={() => handleSnooze(3)}
              >
                <Clock className="mr-1.5 h-3.5 w-3.5" />
                Snooze 3d
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={skipOrSnooze.isPending}
                onClick={() => handleSnooze(7)}
              >
                <Clock className="mr-1.5 h-3.5 w-3.5" />
                Snooze 7d
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                loading={skipOrSnooze.isPending}
                onClick={handleSkip}
              >
                <SkipForward className="mr-1.5 h-3.5 w-3.5" />
                Skip cycle
              </Button>
            </div>
          </div>
        ) : null}

        {/* Metadata Details */}
        <dl className="divide-y divide-line border-t border-b border-line text-sm">
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-fg-muted">Payment account</dt>
            <dd className="text-right font-medium text-fg">{bill.accountName ?? 'Default'}</dd>
          </div>
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-fg-muted">Category</dt>
            <dd className="text-right font-medium text-fg">
              {bill.categoryName ?? 'Uncategorized'}
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-fg-muted">Auto-pay</dt>
            <dd className="text-right font-medium text-fg">
              {bill.autoPay ? 'Enabled' : 'Manual'}
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-fg-muted">Reminders</dt>
            <dd className="text-right font-medium text-fg tabular-nums">
              {bill.reminderDaysBefore.length > 0
                ? bill.reminderDaysBefore.map((d) => `${d}d`).join(', ') + ' before'
                : 'None'}
            </dd>
          </div>
          {isSafeExternalUrl ? (
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-fg-muted">Billing portal</dt>
              <dd>
                <a
                  href={bill.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                >
                  Open portal
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </dd>
            </div>
          ) : null}
          {bill.notes ? (
            <div className="space-y-1 py-2.5">
              <dt className="text-fg-muted">Notes</dt>
              <dd className="text-xs leading-relaxed text-fg">{bill.notes}</dd>
            </div>
          ) : null}
        </dl>

        {/* Price Change History */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-fg">
              <TrendingUp className="h-4 w-4 text-fg-muted" />
              Price-change history
            </h3>
            <span className="text-xs text-fg-muted tabular-nums">
              {bill.priceHistory.length} change{bill.priceHistory.length === 1 ? '' : 's'}
            </span>
          </div>
          {bill.priceHistory.length === 0 ? (
            <p className="text-xs text-fg-muted">
              No rate changes logged yet. Updating the amount records history automatically.
            </p>
          ) : (
            <div className="divide-y divide-line rounded-xl border border-line">
              {bill.priceHistory.map((entry, idx) => (
                <div key={`${entry.changedAt}-${idx}`} className="space-y-1 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-fg tabular-nums">
                      <AmountText
                        amountMinor={entry.previousAmount}
                        currency={bill.currency}
                        kind="neutral"
                      />{' '}
                      →{' '}
                      <AmountText
                        amountMinor={entry.newAmount}
                        currency={bill.currency}
                        kind="neutral"
                      />
                    </span>
                    <span
                      className={
                        entry.deltaMinor > 0
                          ? 'font-semibold text-loss tabular-nums'
                          : 'font-semibold text-gain tabular-nums'
                      }
                    >
                      {entry.deltaMinor > 0 ? '+' : ''}
                      {entry.deltaPercent}%
                    </span>
                  </div>
                  <p className="text-fg-muted">
                    {entry.changedAt.slice(0, 10)}
                    {entry.note ? ` · ${entry.note}` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Payments */}
        <div className="space-y-2.5">
          <h3 className="text-sm font-semibold text-fg">Recent cycle history</h3>
          {bill.recentPayments.length === 0 ? (
            <p className="text-xs text-fg-muted">No recorded payments or skips yet.</p>
          ) : (
            <div className="divide-y divide-line rounded-xl border border-line">
              {bill.recentPayments.map((pay) => (
                <div key={pay.id} className="flex items-center justify-between gap-3 p-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-fg tabular-nums">
                      Due {pay.dueDateKey} · <span className="capitalize">{pay.status}</span>
                    </p>
                    {pay.paidDate ? (
                      <p className="text-fg-muted tabular-nums">Paid {pay.paidDate.slice(0, 10)}</p>
                    ) : pay.snoozedUntil ? (
                      <p className="text-fg-muted tabular-nums">
                        Snoozed to {pay.snoozedUntil.slice(0, 10)}
                      </p>
                    ) : null}
                  </div>
                  <AmountText
                    amountMinor={pay.amount}
                    currency={pay.currency}
                    kind={pay.status === 'paid' ? 'expense' : 'neutral'}
                    className="shrink-0 font-semibold"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Drawer>
  );
}
