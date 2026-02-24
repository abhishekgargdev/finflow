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
        className="h-11 min-h-[44px] inline-flex items-center gap-2.5 rounded-xl bg-surface px-3.5 text-sm text-fg border border-line hover:border-line-strong transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <CalendarRange className="h-4 w-4 text-fg-muted shrink-0" aria-hidden="true" />
        <span className="tabular-nums">
          {formatDate(value.from, { style: 'short' })} — {formatDate(value.to, { style: 'short' })}
        </span>
      </button>

      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-80 rounded-2xl glass-elevated p-4 shadow-float">
          <p className="text-xs font-medium text-fg-muted mb-2.5">Quick presets</p>
          <div className="grid grid-cols-2 gap-1.5 mb-4">
            {PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => {
                  onChange(getDateRangePreset(preset.key));
                  setOpen(false);
                }}
                className="rounded-lg px-2.5 py-2 text-left text-xs font-medium text-fg-secondary bg-surface-subtle hover:bg-accent-soft hover:text-accent transition-colors cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-line">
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
                className="h-9 rounded-lg bg-surface-subtle px-2 text-xs text-fg border border-line tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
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
                className="h-9 rounded-lg bg-surface-subtle px-2 text-xs text-fg border border-line tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
            </label>
          </div>
        </div>
      ) : null}
    </div>
  );
}
