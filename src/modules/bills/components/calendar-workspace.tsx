'use client';

import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  ReceiptText,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ListItemSkeleton, Skeleton, StatCardSkeleton } from '@/components/ui/skeleton';
import {
  CALENDAR_EVENT_KINDS,
  CALENDAR_KIND_META,
  type CalendarEventKind,
  type CalendarViewMode,
} from '@/constants/bills';
import { DEFAULT_CURRENCY } from '@/constants/currencies';
import { ROUTES } from '@/constants/routes';
import { useIsMobile } from '@/hooks/use-mobile';
import { SMOOTH_EASE } from '@/lib/motion';
import { cn } from '@/lib/utils';
import {
  useBillsQuery,
  useCalendarQuery,
  useRescheduleCalendarBillMutation,
} from '../hooks';
import type { BillDTO, CalendarEventDTO } from '../schema';
import { BillFormModal } from './bill-form-modal';
import { CalendarEventDrawer } from './calendar-event-drawer';
import { CalendarGridViews, type CalendarCellDay } from './calendar-grid-views';
import { PayBillModal } from './pay-bill-modal';

function toDateKey(dt: Date): string {
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate(),
  ).padStart(2, '0')}`;
}

function addDaysUtc(dt: Date, days: number): Date {
  return new Date(dt.getTime() + days * 24 * 60 * 60 * 1000);
}

function getMonthGridDays(anchor: Date, todayKey: string): {
  days: CalendarCellDay[];
  fromKey: string;
  toKey: string;
  label: string;
} {
  const year = anchor.getUTCFullYear();
  const month = anchor.getUTCMonth();
  const firstOfMonth = new Date(Date.UTC(year, month, 1));
  const startOffset = firstOfMonth.getUTCDay();
  const gridStart = addDaysUtc(firstOfMonth, -startOffset);

  const days: CalendarCellDay[] = [];
  for (let i = 0; i < 42; i += 1) {
    const dt = addDaysUtc(gridStart, i);
    const key = toDateKey(dt);
    days.push({
      dateKey: key,
      dayNumber: dt.getUTCDate(),
      isCurrentMonth: dt.getUTCMonth() === month,
      isToday: key === todayKey,
    });
  }

  const label = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(firstOfMonth);

  return {
    days,
    fromKey: days[0].dateKey,
    toKey: days[days.length - 1].dateKey,
    label,
  };
}

function getWeekGridDays(anchor: Date, todayKey: string): {
  days: CalendarCellDay[];
  fromKey: string;
  toKey: string;
  label: string;
} {
  const utcDay = new Date(
    Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), anchor.getUTCDate()),
  );
  const weekStart = addDaysUtc(utcDay, -utcDay.getUTCDay());
  const days: CalendarCellDay[] = [];

  for (let i = 0; i < 7; i += 1) {
    const dt = addDaysUtc(weekStart, i);
    const key = toDateKey(dt);
    days.push({
      dateKey: key,
      dayNumber: dt.getUTCDate(),
      isCurrentMonth: true,
      isToday: key === todayKey,
    });
  }

  const fmt = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  const weekEnd = addDaysUtc(weekStart, 6);

  return {
    days,
    fromKey: days[0].dateKey,
    toKey: days[days.length - 1].dateKey,
    label: `${fmt.format(weekStart)} – ${fmt.format(weekEnd)}, ${weekEnd.getUTCFullYear()}`,
  };
}

export function CalendarWorkspace() {
  const isMobile = useIsMobile();
  const prefersReducedMotion = useReducedMotion();

  const [viewOverride, setViewOverride] = useState<CalendarViewMode | null>(null);
  const viewMode: CalendarViewMode = viewOverride ?? (isMobile ? 'agenda' : 'month');

  const [anchorDate, setAnchorDate] = useState<Date>(() => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  });
  const [selectedKinds, setSelectedKinds] = useState<CalendarEventKind[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventDTO | null>(null);
  const [addBillOpen, setAddBillOpen] = useState(false);
  const [payContext, setPayContext] = useState<{ bill: BillDTO; dueDate: string } | null>(null);

  const todayKey = useMemo(() => toDateKey(new Date()), []);

  const rangeInfo = useMemo(() => {
    if (viewMode === 'week') {
      return getWeekGridDays(anchorDate, todayKey);
    }
    return getMonthGridDays(anchorDate, todayKey);
  }, [anchorDate, viewMode, todayKey]);

  const calendarQuery = useCalendarQuery(
    rangeInfo.fromKey,
    rangeInfo.toKey,
    selectedKinds.length > 0 ? selectedKinds : undefined,
  );
  const billsQuery = useBillsQuery({ limit: 100 });
  const rescheduleMutation = useRescheduleCalendarBillMutation();

  const events = useMemo(() => calendarQuery.data?.events ?? [], [calendarQuery.data]);
  const currency = calendarQuery.data?.currency ?? DEFAULT_CURRENCY;

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventDTO[]>();
    for (const ev of events) {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [events]);

  const agendaGroups = useMemo(() => {
    const keys = [...eventsByDate.keys()].sort();
    return keys.map((dateKey) => ({
      dateKey,
      items: eventsByDate.get(dateKey) ?? [],
    }));
  }, [eventsByDate]);

  const navigateRange = (direction: -1 | 1) => {
    setAnchorDate((prev) => {
      if (viewMode === 'week') {
        return addDaysUtc(prev, direction * 7);
      }
      return new Date(Date.UTC(prev.getUTCFullYear(), prev.getUTCMonth() + direction, 1));
    });
  };

  const jumpToToday = () => {
    const now = new Date();
    setAnchorDate(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())));
  };

  const toggleKindFilter = (kind: CalendarEventKind) => {
    setSelectedKinds((prev) =>
      prev.includes(kind) ? prev.filter((k) => k !== kind) : [...prev, kind],
    );
  };

  const handleDropBill = (payload: {
    billId: string;
    originalDueDate: string;
    newDateKey: string;
  }) => {
    rescheduleMutation.mutate({
      billId: payload.billId,
      originalDueDate: `${payload.originalDueDate}T00:00:00.000Z`,
      newDueDate: `${payload.newDateKey}T00:00:00.000Z`,
    });
  };

  const handleMarkBillPaidFromDrawer = (billId: string, dueDateIso: string) => {
    const found = billsQuery.data?.items.find((b) => b.id === billId);
    if (!found) return;
    setSelectedEvent(null);
    setPayContext({ bill: found, dueDate: dueDateIso });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial Calendar"
        description="Unified schedule of bills, subscriptions, EMIs, credit-card dues, loans, salary days, and SIPs. Drag any unpaid bill onto another date to reschedule."
        actions={
          <>
            <Link
              href={ROUTES.BILLS}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3.5 h-10 text-xs font-medium text-fg hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0"
            >
              <ReceiptText className="h-4 w-4 text-accent" />
              Manage bills
            </Link>
            <Button
              type="button"
              onClick={() => setAddBillOpen(true)}
              className="whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Add bill
            </Button>
          </>
        }
      />

      {/* Period Cashflow KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {calendarQuery.isLoading ? (
          <>
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </>
        ) : (
          <>
            <StatCard
              label="Scheduled outflow"
              value={calendarQuery.data?.totals.totalOutflowMinor ?? 0}
              format="currency"
              currency={currency}
              subtitle={`${calendarQuery.data?.totals.billCount ?? 0} bill & subscription cycles`}
              icon={<ArrowUpRight className="h-4 w-4" />}
            />
            <StatCard
              label="Expected inflow"
              value={calendarQuery.data?.totals.totalInflowMinor ?? 0}
              format="currency"
              currency={currency}
              subtitle="Recurring salary & receivables"
              icon={<ArrowDownLeft className="h-4 w-4" />}
            />
            <StatCard
              label="Net calendar cashflow"
              value={calendarQuery.data?.totals.netCashflowMinor ?? 0}
              format="currency"
              currency={currency}
              subtitle={`${calendarQuery.data?.totals.eventCount ?? 0} events in view`}
              icon={<CalendarDays className="h-4 w-4" />}
            />
            <StatCard
              label="Overdue items"
              value={calendarQuery.data?.totals.overdueCount ?? 0}
              format="number"
              subtitle={
                (calendarQuery.data?.totals.overdueCount ?? 0) > 0
                  ? 'Requires attention'
                  : 'All caught up'
              }
              icon={<AlertTriangle className="h-4 w-4" />}
            />
          </>
        )}
      </div>

      {/* Calendar Card */}
      <Card className="overflow-hidden">
        {/* Top Toolbar */}
        <div className="p-4 border-b border-line flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => navigateRange(-1)}
              aria-label="Previous period"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={jumpToToday}>
              Today
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => navigateRange(1)}
              aria-label="Next period"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <h2 className="text-base font-semibold text-fg ml-2 tabular-nums">
              {rangeInfo.label}
            </h2>
          </div>

          <div className="flex items-center gap-1 p-1 bg-surface-subtle rounded-xl self-start md:self-auto">
            {(['month', 'week', 'agenda'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewOverride(mode)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors min-h-[36px] whitespace-nowrap',
                  viewMode === mode
                    ? 'bg-surface text-fg shadow-sm'
                    : 'text-fg-muted hover:text-fg',
                )}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {/* Color-Coded Category Filter Legend */}
        <div className="px-4 py-2.5 border-b border-line bg-surface-subtle/30 flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setSelectedKinds([])}
            className={cn(
              'px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0',
              selectedKinds.length === 0
                ? 'bg-accent text-accent-fg'
                : 'text-fg-muted hover:text-fg',
            )}
          >
            All events
          </button>
          {CALENDAR_EVENT_KINDS.map((kind) => {
            const meta = CALENDAR_KIND_META[kind];
            const active = selectedKinds.includes(kind);
            return (
              <button
                key={kind}
                type="button"
                onClick={() => toggleKindFilter(kind)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 border',
                  active
                    ? meta.chipClass
                    : 'border-transparent text-fg-muted hover:text-fg hover:bg-surface-subtle',
                )}
              >
                <span className={cn('h-2 w-2 rounded-full shrink-0', meta.dotClass)} />
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        {calendarQuery.isLoading ? (
          <div className="p-4 space-y-3">
            <Skeleton className="h-72 w-full" />
            <ListItemSkeleton />
          </div>
        ) : calendarQuery.isError ? (
          <div className="p-6">
            <ErrorState
              title="Could not load financial calendar"
              message="Please try refreshing the date range."
              onRetry={() => void calendarQuery.refetch()}
            />
          </div>
        ) : viewMode === 'agenda' ? (
          agendaGroups.length === 0 ? (
            <div className="p-6">
              <EmptyState
                illustration="calendarBills"
                illustrationTone="accent"
                title="No financial events in this period"
                description="Add a recurring bill, loan due date, credit card due day, or SIP to populate your timeline."
                actionLabel="Add bill"
                onAction={() => setAddBillOpen(true)}
              />
            </div>
          ) : (
            <div className="divide-y divide-line">
              {agendaGroups.map((group) => (
                <div key={group.dateKey} className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3
                      className={cn(
                        'text-xs font-semibold tabular-nums',
                        group.dateKey === todayKey ? 'text-accent' : 'text-fg-muted',
                      )}
                    >
                      {group.dateKey}
                      {group.dateKey === todayKey ? ' · Today' : ''}
                    </h3>
                    <span className="text-xs text-fg-muted tabular-nums">
                      {group.items.length} event{group.items.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {group.items.map((ev, idx) => {
                      const meta = CALENDAR_KIND_META[ev.kind];
                      return (
                        <motion.button
                          key={ev.id}
                          type="button"
                          initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: 0.16,
                            delay: Math.min(idx * 0.02, 0.12),
                            ease: SMOOTH_EASE,
                          }}
                          onClick={() => setSelectedEvent(ev)}
                          className="w-full text-left rounded-xl border border-line bg-surface-subtle/50 hover:bg-surface-subtle p-3.5 flex items-center justify-between gap-3 transition-colors min-h-[56px]"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <span
                              className={cn('h-2.5 w-2.5 rounded-full mt-1.5 shrink-0', meta.dotClass)}
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-fg truncate">
                                {ev.title}
                              </p>
                              <p className="text-xs text-fg-muted truncate">
                                {meta.label}
                                {ev.subtitle ? ` · ${ev.subtitle}` : ''}
                                {ev.status === 'overdue' ? ' · Overdue' : ''}
                                {ev.isRescheduled ? ' · Rescheduled' : ''}
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <AmountText
                              amountMinor={ev.amountMinor}
                              currency={ev.currency}
                              kind={ev.direction === 'inflow' ? 'income' : 'expense'}
                              className="text-sm font-semibold block"
                            />
                            <span className="text-[11px] text-fg-muted capitalize">
                              {ev.status}
                            </span>
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          <CalendarGridViews
            mode={viewMode}
            days={rangeInfo.days}
            eventsByDate={eventsByDate}
            onSelectEvent={(ev) => setSelectedEvent(ev)}
            onDropBillOnDate={handleDropBill}
          />
        )}
      </Card>

      <CalendarEventDrawer
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        event={selectedEvent}
        onMarkBillPaid={handleMarkBillPaidFromDrawer}
      />

      <BillFormModal
        open={addBillOpen}
        onClose={() => setAddBillOpen(false)}
        defaultCurrency={currency}
      />

      <PayBillModal
        open={Boolean(payContext)}
        onClose={() => setPayContext(null)}
        bill={payContext?.bill ?? null}
        overrideDueDate={payContext?.dueDate ?? null}
      />
    </div>
  );
}
