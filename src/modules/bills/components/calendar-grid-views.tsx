'use client';

import { AlertTriangle, GripVertical } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useState, type DragEvent } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { CALENDAR_KIND_META } from '@/constants/bills';
import { SMOOTH_EASE } from '@/lib/motion';
import { cn } from '@/lib/utils';
import type { CalendarEventDTO } from '../schema';

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export interface CalendarCellDay {
  dateKey: string;
  dayNumber: number;
  isCurrentMonth: boolean;
  isToday: boolean;
}

export interface CalendarGridViewsProps {
  mode: 'month' | 'week';
  days: readonly CalendarCellDay[];
  eventsByDate: ReadonlyMap<string, CalendarEventDTO[]>;
  onSelectEvent: (event: CalendarEventDTO) => void;
  onDropBillOnDate: (payload: {
    billId: string;
    originalDueDate: string;
    newDateKey: string;
  }) => void;
}

export function CalendarGridViews({
  mode,
  days,
  eventsByDate,
  onSelectEvent,
  onDropBillOnDate,
}: CalendarGridViewsProps) {
  const prefersReducedMotion = useReducedMotion();
  const [dragOverDateKey, setDragOverDateKey] = useState<string | null>(null);

  const handleDragStart = (e: DragEvent<HTMLButtonElement>, event: CalendarEventDTO) => {
    if (!event.draggable || !event.metadata.billId) return;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData(
      'application/json',
      JSON.stringify({
        billId: event.metadata.billId,
        originalDueDate: event.originalDate,
      }),
    );
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>, dateKey: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverDateKey !== dateKey) {
      setDragOverDateKey(dateKey);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>, targetDateKey: string) => {
    e.preventDefault();
    setDragOverDateKey(null);
    const raw = e.dataTransfer.getData('application/json');
    if (!raw) return;

    try {
      const parsed = JSON.parse(raw) as { billId?: string; originalDueDate?: string };
      if (parsed.billId && parsed.originalDueDate) {
        onDropBillOnDate({
          billId: parsed.billId,
          originalDueDate: parsed.originalDueDate,
          newDateKey: targetDateKey,
        });
      }
    } catch {
      // Ignore invalid drag payload
    }
  };

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[680px]">
        {/* Weekday header */}
        <div className="grid grid-cols-7 border-b border-line bg-surface-subtle/60">
          {WEEKDAY_LABELS.map((day) => (
            <div
              key={day}
              className="px-3 py-2 text-xs font-medium text-fg-muted text-center border-r last:border-r-0 border-line"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Day cells */}
        <div className="grid grid-cols-7">
          {days.map((day, idx) => {
            const cellEvents = eventsByDate.get(day.dateKey) ?? [];
            const isDropTarget = dragOverDateKey === day.dateKey;
            const visibleLimit = mode === 'week' ? 8 : 3;
            const visibleEvents = cellEvents.slice(0, visibleLimit);
            const overflowCount = Math.max(0, cellEvents.length - visibleLimit);

            return (
              <motion.div
                key={day.dateKey}
                initial={prefersReducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{
                  duration: 0.16,
                  delay: Math.min(idx * 0.006, 0.14),
                  ease: SMOOTH_EASE,
                }}
                onDragOver={(e) => handleDragOver(e, day.dateKey)}
                onDragLeave={() => {
                  if (dragOverDateKey === day.dateKey) setDragOverDateKey(null);
                }}
                onDrop={(e) => handleDrop(e, day.dateKey)}
                className={cn(
                  'border-b border-r last:border-r-0 border-line p-2 transition-colors flex flex-col gap-1.5',
                  mode === 'week' ? 'min-h-[240px]' : 'min-h-[126px]',
                  !day.isCurrentMonth && mode === 'month' && 'bg-surface-subtle/35 opacity-65',
                  isDropTarget && 'bg-accent/10 ring-2 ring-inset ring-accent',
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={cn(
                      'inline-flex items-center justify-center h-6 min-w-6 px-1.5 rounded-md text-xs font-semibold tabular-nums',
                      day.isToday
                        ? 'bg-accent text-accent-fg'
                        : 'text-fg-muted',
                    )}
                  >
                    {day.dayNumber}
                  </span>
                  {cellEvents.some((ev) => ev.status === 'overdue') ? (
                    <AlertTriangle
                      className="h-3.5 w-3.5 text-loss shrink-0"
                      aria-label="Contains overdue items"
                    />
                  ) : null}
                </div>

                <div className="space-y-1 flex-1">
                  {visibleEvents.map((ev) => {
                    const meta = CALENDAR_KIND_META[ev.kind];
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        draggable={ev.draggable}
                        onDragStart={(e) => handleDragStart(e, ev)}
                        onClick={() => onSelectEvent(ev)}
                        title={
                          ev.draggable
                            ? `${ev.title} — Click for details or drag onto another day to reschedule`
                            : `${ev.title} — Click for details`
                        }
                        className={cn(
                          'w-full text-left rounded-md border px-1.5 py-1 text-[11px] leading-tight transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                          meta.chipClass,
                          ev.status === 'paid' && 'opacity-55 line-through',
                          ev.status === 'skipped' && 'opacity-45 line-through',
                          ev.draggable && 'cursor-grab active:cursor-grabbing',
                        )}
                      >
                        <div className="flex items-center gap-1 min-w-0">
                          {ev.draggable ? (
                            <GripVertical className="h-3 w-3 opacity-60 shrink-0" aria-hidden="true" />
                          ) : (
                            <span
                              className={cn('h-1.5 w-1.5 rounded-full shrink-0', meta.dotClass)}
                              aria-hidden="true"
                            />
                          )}
                          <span className="truncate font-medium flex-1">{ev.title}</span>
                        </div>
                        {mode === 'week' && ev.amountMinor > 0 ? (
                          <div className="mt-0.5 pl-4 text-[10px] opacity-90 tabular-nums">
                            <AmountText
                              amountMinor={ev.amountMinor}
                              currency={ev.currency}
                              kind="neutral"
                              compact
                              className="text-current"
                            />
                          </div>
                        ) : null}
                      </button>
                    );
                  })}

                  {overflowCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        const firstHidden = cellEvents[visibleLimit];
                        if (firstHidden) onSelectEvent(firstHidden);
                      }}
                      className="w-full text-left px-1.5 py-0.5 text-[11px] font-medium text-fg-muted hover:text-fg tabular-nums"
                    >
                      +{overflowCount} more
                    </button>
                  ) : null}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
