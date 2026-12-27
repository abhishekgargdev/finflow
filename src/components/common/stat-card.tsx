'use client';

import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';

export interface StatCardProps {
  label: string;
  /** Numeric value: minor units when format='currency', or plain number otherwise */
  value: number;
  format?: 'currency' | 'number' | 'percent';
  currency?: CurrencyCode;
  deltaPercent?: number;
  deltaLabel?: string;
  /** When true, negative deltas render green and positive deltas render red (e.g. Expenses). */
  invertDeltaColor?: boolean;
  subtitle?: string;
  icon?: ReactNode;
  className?: string;
}

function useAnimatedValue(target: number, decimals = 0, durationMs = 550): number {
  const [display, setDisplay] = useState(target);
  const previousRef = useRef(target);

  useEffect(() => {
    const from = previousRef.current;
    const diff = target - from;
    if (diff === 0) return;

    const factor = 10 ** decimals;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let frameId = 0;
    const start = performance.now();

    const step = (now: number) => {
      if (prefersReduced) {
        setDisplay(target);
        previousRef.current = target;
        return;
      }
      const elapsed = Math.min(1, (now - start) / durationMs);
      const eased = 1 - (1 - elapsed) ** 3;
      setDisplay(Math.round((from + diff * eased) * factor) / factor);
      if (elapsed < 1) {
        frameId = requestAnimationFrame(step);
      } else {
        setDisplay(target);
        previousRef.current = target;
      }
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [target, decimals, durationMs]);

  return display;
}

export function StatCard({
  label,
  value,
  format = 'currency',
  currency = DEFAULT_CURRENCY,
  deltaPercent,
  deltaLabel = 'vs last month',
  invertDeltaColor = false,
  subtitle,
  icon,
  className,
}: StatCardProps) {
  const animated = useAnimatedValue(value, format === 'percent' ? 1 : 0);

  const formattedValue =
    format === 'currency'
      ? formatMoney(animated, { currency, hideDecimals: Math.abs(animated) >= 100_000_00 })
      : format === 'percent'
        ? `${animated.toFixed(1)}%`
        : new Intl.NumberFormat('en-IN').format(animated);

  const isPositive = (deltaPercent ?? 0) > 0;
  const isNegative = (deltaPercent ?? 0) < 0;
  const deltaToneClass = isPositive
    ? invertDeltaColor
      ? 'text-loss'
      : 'text-gain'
    : isNegative
      ? invertDeltaColor
        ? 'text-gain'
        : 'text-loss'
      : 'text-fg-muted';

  return (
    <Card variant="glass" padding="md" className={cn('min-w-0 flex flex-col justify-between gap-3', className)}>
      <div className="flex items-center justify-between gap-2.5 sm:gap-3">
        <span className="text-xs font-medium text-fg-muted min-w-0 truncate">{label}</span>
        {icon ? (
          <span className="h-9 w-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
            {icon}
          </span>
        ) : null}
      </div>

      <div className="text-xl sm:text-2xl font-semibold tracking-tight text-fg tabular-nums break-words">
        {formattedValue}
      </div>

      {deltaPercent !== undefined ? (
        <div className="flex items-center gap-1.5 text-xs">
          <span
            className={cn(
              'inline-flex items-center gap-0.5 font-medium tabular-nums',
              deltaToneClass,
            )}
          >
            {isPositive ? (
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            ) : isNegative ? (
              <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isPositive ? '+' : ''}
            {deltaPercent.toFixed(1)}%
          </span>
          <span className="text-fg-muted truncate">{deltaLabel}</span>
        </div>
      ) : subtitle ? (
        <p className="text-xs text-fg-muted truncate">{subtitle}</p>
      ) : null}
    </Card>
  );
}
