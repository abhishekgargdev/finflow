'use client';

import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  SkipForward,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { CALENDAR_KIND_META } from '@/constants/bills';
import {
  useRescheduleCalendarBillMutation,
  useSkipOrSnoozeBillMutation,
} from '../hooks';
import type { CalendarEventDTO } from '../schema';

export interface CalendarEventDrawerProps {
  open: boolean;
  onClose: () => void;
  event: CalendarEventDTO | null;
  onMarkBillPaid?: (billId: string, dueDate: string) => void;
}

export function CalendarEventDrawer({
  open,
  onClose,
  event,
  onMarkBillPaid,
}: CalendarEventDrawerProps) {
  const rescheduleMutation = useRescheduleCalendarBillMutation();
  const skipOrSnooze = useSkipOrSnoozeBillMutation();
  const [rescheduleDraft, setRescheduleDraft] = useState<{
    eventId: string;
    date: string;
  } | null>(null);

  if (!event) return null;

  const rescheduleDate =
    rescheduleDraft && rescheduleDraft.eventId === event.id
      ? rescheduleDraft.date
      : event.date;

  const meta = CALENDAR_KIND_META[event.kind];
  const isBillEvent = Boolean(event.metadata.billId);
  const canModifyCycle = isBillEvent && event.status !== 'paid' && event.status !== 'skipped';
  const safeExternalUrl =
    event.metadata.url &&
    (event.metadata.url.startsWith('https://') || event.metadata.url.startsWith('http://'))
      ? event.metadata.url
      : null;

  const handleReschedule = async () => {
    if (!event.metadata.billId || !rescheduleDate || rescheduleDate === event.date) return;
    await rescheduleMutation.mutateAsync({
      billId: event.metadata.billId,
      originalDueDate: `${event.originalDate}T00:00:00.000Z`,
      newDueDate: `${rescheduleDate}T00:00:00.000Z`,
    });
    onClose();
  };

  const handleSnooze = async () => {
    if (!event.metadata.billId) return;
    await skipOrSnooze.mutateAsync({
      id: event.metadata.billId,
      data: {
        action: 'snooze',
        dueDate: `${event.originalDate}T00:00:00.000Z`,
        snoozeDays: 3,
      },
    });
    onClose();
  };

  const handleSkip = async () => {
    if (!event.metadata.billId) return;
    await skipOrSnooze.mutateAsync({
      id: event.metadata.billId,
      data: {
        action: 'skip',
        dueDate: `${event.originalDate}T00:00:00.000Z`,
      },
    });
    onClose();
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={event.title}
      description={`${meta.label} · ${event.date}${event.isRescheduled ? ` (moved from ${event.originalDate})` : ''}`}
      footer={
        <div className="flex items-center justify-between w-full gap-2">
          <Link
            href={event.link}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
          >
            Open module
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          {canModifyCycle && onMarkBillPaid && event.metadata.billId ? (
            <Button
              type="button"
              size="sm"
              onClick={() => onMarkBillPaid(event.metadata.billId!, `${event.originalDate}T00:00:00.000Z`)}
            >
              <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
              Mark paid
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="space-y-6">
        <div className="rounded-xl border border-line bg-surface-subtle p-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-fg-muted">
              {event.direction === 'inflow' ? 'Expected inflow' : 'Scheduled outflow'}
            </p>
            <p className="text-2xl font-semibold mt-1 tabular-nums">
              <AmountText
                amountMinor={event.amountMinor}
                currency={event.currency}
                kind={event.direction === 'inflow' ? 'income' : 'expense'}
              />
            </p>
          </div>
          <div className="text-right">
            <span className="text-xs text-fg-muted block">Status</span>
            <span
              className={
                event.status === 'overdue'
                  ? 'text-sm font-semibold text-loss capitalize'
                  : event.status === 'paid'
                    ? 'text-sm font-semibold text-gain capitalize'
                    : 'text-sm font-semibold text-fg capitalize'
              }
            >
              {event.status}
            </span>
          </div>
        </div>

        <dl className="divide-y divide-line border-t border-b border-line text-sm">
          <div className="py-2.5 flex justify-between gap-4">
            <dt className="text-fg-muted">Category</dt>
            <dd className="text-fg font-medium text-right">{meta.label}</dd>
          </div>
          {event.subtitle ? (
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-fg-muted">Details</dt>
              <dd className="text-fg font-medium text-right">{event.subtitle}</dd>
            </div>
          ) : null}
          {event.metadata.accountName ? (
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-fg-muted">Account</dt>
              <dd className="text-fg font-medium text-right">{event.metadata.accountName}</dd>
            </div>
          ) : null}
          {event.metadata.categoryName ? (
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-fg-muted">Expense category</dt>
              <dd className="text-fg font-medium text-right">{event.metadata.categoryName}</dd>
            </div>
          ) : null}
          <div className="py-2.5 flex justify-between gap-4">
            <dt className="text-fg-muted">Auto-pay</dt>
            <dd className="text-fg font-medium text-right">{event.autoPay ? 'Yes' : 'Manual'}</dd>
          </div>
          {safeExternalUrl ? (
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-fg-muted">Portal</dt>
              <dd>
                <a
                  href={safeExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-accent hover:underline font-medium"
                >
                  Open site
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </dd>
            </div>
          ) : null}
          {event.metadata.notes ? (
            <div className="py-2.5 space-y-1">
              <dt className="text-fg-muted">Notes</dt>
              <dd className="text-xs text-fg leading-relaxed">{event.metadata.notes}</dd>
            </div>
          ) : null}
        </dl>

        {/* One-off reschedule + snooze/skip for bill occurrences */}
        {canModifyCycle ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <label
                htmlFor="calendar-reschedule-date"
                className="text-xs font-medium text-fg-muted flex items-center gap-1.5"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                Reschedule this occurrence (one-off)
              </label>
              <div className="flex items-center gap-2">
                <Input
                  id="calendar-reschedule-date"
                  type="date"
                  value={rescheduleDate}
                  onChange={(e) =>
                    setRescheduleDraft({ eventId: event.id, date: e.target.value })
                  }
                  disabled={rescheduleMutation.isPending}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={rescheduleMutation.isPending}
                  disabled={!rescheduleDate || rescheduleDate === event.date}
                  onClick={handleReschedule}
                  className="shrink-0 whitespace-nowrap"
                >
                  Move date
                </Button>
              </div>
              <p className="text-[11px] text-fg-muted">
                You can also drag this bill onto any day cell in Month or Week view. Future recurring cycles stay on their regular schedule.
              </p>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={skipOrSnooze.isPending}
                onClick={handleSnooze}
              >
                <Clock className="h-3.5 w-3.5 mr-1.5" />
                Snooze 3d
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                loading={skipOrSnooze.isPending}
                onClick={handleSkip}
              >
                <SkipForward className="h-3.5 w-3.5 mr-1.5" />
                Skip cycle
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </Drawer>
  );
}
