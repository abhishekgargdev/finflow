'use client';

import { CalendarRange } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  formatDate,
  getDateRangePreset,
  toInputDateString,
  type DateRangePreset,
  type DateRangeValue,
} from '@/lib/date';
import { cn } from '@/lib/utils';

export interface DateRangePickerProps {
  value: DateRangeValue;
  onChange: (range: DateRangeValue) => void;
  className?: string;
}

const PRESETS: readonly { key: DateRangePreset; label: string }[] = [
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
  { key: '90d', label: 'Last 90 days' },
  { key: 'mtd', label: 'Month to date' },
  { key: 'ytd', label: 'Year to date' },
];

export function DateRangePicker({ value, onChange, className }: DateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div ref={containerRef} className={cn('relative inline-block', className)}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-11 min-h-[44px] shrink-0 cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 text-sm whitespace-nowrap text-fg transition-colors hover:border-line-strong focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
      >
        <CalendarRange className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
        <span className="tabular-nums">
          {formatDate(value.from, { style: 'short' })} — {formatDate(value.to, { style: 'short' })}
        </span>
      </button>

      {open ? (
        <div className="glass-elevated absolute left-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl p-4 shadow-float sm:right-0 sm:left-auto">
          <p className="mb-2.5 text-xs font-medium text-fg-muted">Quick presets</p>
          <div className="mb-4 grid grid-cols-2 gap-1.5">
            {PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => {
                  onChange(getDateRangePreset(preset.key));
                  setOpen(false);
                }}
                className="cursor-pointer rounded-lg bg-surface-subtle px-2.5 py-2 text-left text-xs font-medium text-fg-secondary transition-colors hover:bg-accent-soft hover:text-accent"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2.5 border-t border-line pt-3 min-[340px]:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-fg-muted">From</span>
              <input
                type="date"
                value={toInputDateString(value.from)}
                onChange={(event) => {
                  if (!event.target.value) return;
                  const nextFrom = new Date(`${event.target.value}T00:00:00`);
                  if (!Number.isNaN(nextFrom.getTime())) {
                    onChange({
                      from: nextFrom,
                      to: nextFrom > value.to ? nextFrom : value.to,
                    });
                  }
                }}
                className="h-9 rounded-lg border border-line bg-surface-subtle px-2 text-xs text-fg tabular-nums focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-fg-muted">To</span>
              <input
                type="date"
                value={toInputDateString(value.to)}
                onChange={(event) => {
                  if (!event.target.value) return;
                  const nextTo = new Date(`${event.target.value}T23:59:59`);
                  if (!Number.isNaN(nextTo.getTime())) {
                    onChange({
                      from: nextTo < value.from ? nextTo : value.from,
                      to: nextTo,
                    });
                  }
                }}
                className="h-9 rounded-lg border border-line bg-surface-subtle px-2 text-xs text-fg tabular-nums focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
              />
            </label>
          </div>
        </div>
      ) : null}
    </div>
  );
}
