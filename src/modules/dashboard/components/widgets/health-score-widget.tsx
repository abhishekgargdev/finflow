'use client';

import { motion } from 'motion/react';
import { cn } from '@/lib/utils';
import type { FinancialHealthScoreDTO } from '@/modules/dashboard/schema';

export interface HealthScoreWidgetProps {
  data: FinancialHealthScoreDTO;
}

export function HealthScoreWidget({ data }: HealthScoreWidgetProps) {
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, data.score));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  const scoreToneClass =
    clamped >= 80
      ? 'stroke-gain text-gain'
      : clamped >= 65
        ? 'stroke-accent text-accent'
        : clamped >= 45
          ? 'stroke-warning text-warning'
          : 'stroke-loss text-loss';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row items-center gap-5">
        {/* Radial 0–100 Gauge */}
        <div className="relative h-36 w-36 shrink-0 flex items-center justify-center">
          <svg
            className="h-36 w-36 -rotate-90"
            viewBox="0 0 140 140"
            role="img"
            aria-label={`Financial health score ${data.score} out of 100, rated ${data.band}`}
          >
            <circle
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              strokeWidth="10"
              className="stroke-surface-subtle"
            />
            <motion.circle
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              initial={{ strokeDashoffset: circumference }}
              animate={{ strokeDashoffset }}
              transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
              className={scoreToneClass}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-3xl font-semibold text-fg tabular-nums">{data.score}</span>
            <span className="text-xs font-medium text-fg-muted">{data.band}</span>
          </div>
        </div>

        {/* Driving Factor Breakdown */}
        <div className="flex-1 w-full space-y-2.5">
          {data.factors.map((factor) => {
            const pct = Math.round((factor.score / factor.maxScore) * 100);
            const barClass =
              factor.status === 'strong'
                ? 'bg-gain'
                : factor.status === 'moderate'
                  ? 'bg-warning'
                  : 'bg-loss';

            return (
              <div key={factor.id} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-fg truncate">{factor.label}</span>
                  <span className="text-fg-muted tabular-nums shrink-0">
                    {factor.score}/{factor.maxScore}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-surface-subtle overflow-hidden">
                  <div
                    className={cn('h-full rounded-full transition-all duration-500', barClass)}
                    style={{ width: `${Math.max(4, pct)}%` }}
                  />
                </div>
                <p className="text-[11px] text-fg-muted truncate">{factor.detail}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
