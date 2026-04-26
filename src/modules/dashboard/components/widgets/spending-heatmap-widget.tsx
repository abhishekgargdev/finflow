'use client';

import { useState } from 'react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CurrencyCode } from '@/constants/currencies';
import { formatDate } from '@/lib/date';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { HeatmapDayDTO, WeekdayPatternPointDTO } from '@/modules/dashboard/schema';

export interface SpendingHeatmapWidgetProps {
  heatmap: readonly HeatmapDayDTO[];
  weekdays: readonly WeekdayPatternPointDTO[];
  peakWeekday: string | null;
  currency: CurrencyCode;
}

const HEATMAP_LEVEL_CLASSES: Record<HeatmapDayDTO['level'], string> = {
  0: 'bg-surface-subtle border border-line/60',
  1: 'bg-accent/25',
  2: 'bg-accent/45',
  3: 'bg-accent/70',
  4: 'bg-accent',
};

export function SpendingHeatmapWidget({
  heatmap,
  weekdays,
  peakWeekday,
  currency,
}: SpendingHeatmapWidgetProps) {
  const [hovered, setHovered] = useState<HeatmapDayDTO | null>(null);

  // Organize 91 days into 13 columns of 7 days (GitHub style)
  const columns: HeatmapDayDTO[][] = [];
  for (let i = 0; i < heatmap.length; i += 7) {
    columns.push(heatmap.slice(i, i + 7));
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* GitHub-style Calendar Heatmap */}
      <div className="lg:col-span-7 space-y-3">
        <div className="flex items-center justify-between gap-2 text-xs text-fg-muted">
          <span>Last 13 weeks daily intensity</span>
          <span className="tabular-nums text-fg-secondary min-h-[16px]">
            {hovered
              ? `${formatDate(hovered.dateKey, { style: 'medium' })} · ${formatMoney(hovered.totalMinor, { currency })} (${hovered.count})`
              : 'Hover any day for spend'}
          </span>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="inline-flex gap-1.5" role="grid" aria-label="Daily spending heatmap">
            {columns.map((week, colIdx) => (
              <div key={colIdx} className="flex flex-col gap-1.5">
                {week.map((day) => (
                  <button
                    key={day.dateKey}
                    type="button"
                    onMouseEnter={() => setHovered(day)}
                    onFocus={() => setHovered(day)}
                    onMouseLeave={() => setHovered(null)}
                    aria-label={`${day.dateKey}: ${formatMoney(day.totalMinor, { currency })}`}
                    className={cn(
                      'h-4 w-4 rounded-[4px] transition-transform hover:scale-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer',
                      HEATMAP_LEVEL_CLASSES[day.level],
                    )}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-1.5 text-[11px] text-fg-muted">
          <span>Less</span>
          {([0, 1, 2, 3, 4] as const).map((lvl) => (
            <span
              key={lvl}
              className={cn('h-3 w-3 rounded-[3px]', HEATMAP_LEVEL_CLASSES[lvl])}
              aria-hidden="true"
            />
          ))}
          <span>More</span>
        </div>
      </div>

      {/* Weekday Spending Pattern */}
      <div className="lg:col-span-5 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs text-fg-muted">
          <span>Weekday pattern</span>
          {peakWeekday ? (
            <span className="text-fg-secondary font-medium">Peak: {peakWeekday}</span>
          ) : null}
        </div>
        <div className="h-40 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={[...weekdays]} margin={{ top: 6, right: 4, left: 0, bottom: 0 }}>
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: 'var(--color-fg-muted)' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis hide />
              <RechartsTooltip
                contentStyle={{
                  backgroundColor: 'var(--color-surface)',
                  borderColor: 'var(--color-line)',
                  borderRadius: '12px',
                  fontSize: '12px',
                }}
                formatter={(value: unknown) => [
                  formatMoney(Number(value ?? 0), { currency }),
                  'Total Spend',
                ]}
              />
              <Bar
                dataKey="totalMinor"
                fill="#38BDF8"
                radius={[5, 5, 0, 0]}
                isAnimationActive
                animationDuration={600}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
