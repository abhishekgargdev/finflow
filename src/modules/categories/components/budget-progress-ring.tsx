'use client';

import { motion, useReducedMotion } from 'motion/react';
import { getCategoryColorOption, type CategoryTone } from '@/constants/categories';
import { SMOOTH_EASE } from '@/lib/motion';
import { cn } from '@/lib/utils';
import type { BudgetProgressStatus } from '@/modules/categories/schema';

export interface BudgetProgressRingProps {
  percent: number;
  status: BudgetProgressStatus;
  tone: CategoryTone;
  size?: number;
  strokeWidth?: number;
}

/**
 * Animated circular budget utilization gauge with semantic warning/exceeded thresholds.
 */
export function BudgetProgressRing({
  percent,
  status,
  tone,
  size = 56,
  strokeWidth = 5,
}: BudgetProgressRingProps) {
  const reducedMotion = useReducedMotion();
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clampedPercent = Math.min(100, Math.max(0, percent));
  const strokeDashoffset = circumference - (clampedPercent / 100) * circumference;

  const toneOption = getCategoryColorOption(tone);
  const strokeClass =
    status === 'exceeded'
      ? 'stroke-loss'
      : status === 'warning'
        ? 'stroke-warning'
        : status === 'normal'
          ? toneOption.ringStrokeClass
          : 'stroke-line-strong';

  const labelClass =
    status === 'exceeded'
      ? 'text-loss'
      : status === 'warning'
        ? 'text-warning'
        : 'text-fg-secondary';

  const displayValue =
    status === 'unbudgeted'
      ? '—'
      : percent > 999
        ? '999%+'
        : `${Math.round(percent)}%`;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={
        status === 'unbudgeted'
          ? 'No monthly budget set'
          : `${Math.round(percent)}% of monthly budget used`
      }
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-surface-subtle"
        />
        {status !== 'unbudgeted' ? (
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={
              reducedMotion ? { strokeDashoffset } : { strokeDashoffset: circumference }
            }
            animate={{ strokeDashoffset }}
            transition={{ duration: reducedMotion ? 0 : 0.65, ease: SMOOTH_EASE }}
            className={strokeClass}
          />
        ) : null}
      </svg>
      <span className={cn('absolute text-[11px] font-semibold tabular-nums', labelClass)}>
        {displayValue}
      </span>
    </div>
  );
}
