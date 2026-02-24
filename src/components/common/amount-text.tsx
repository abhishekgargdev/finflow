'use client';

import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';

export interface AmountTextProps {
  /** Integer minor units (paise/cents) */
  minorUnits?: number;
  /** Alias for minorUnits in integer minor units (paise/cents) */
  amountMinor?: number;
  currency?: CurrencyCode;
  kind?: 'auto' | 'income' | 'expense' | 'neutral';
  /** Alias for kind */
  type?: 'auto' | 'income' | 'expense' | 'neutral';
  showSign?: boolean;
  compact?: boolean;
  hideDecimals?: boolean;
  className?: string;
}

/**
 * Displays integer minor-unit monetary values with consistent tabular numerals
 * and semantic green/red polarity across the entire app.
 */
export function AmountText({
  minorUnits,
  amountMinor,
  currency = DEFAULT_CURRENCY,
  kind,
  type,
  showSign = false,
  compact = false,
  hideDecimals = false,
  className,
}: AmountTextProps) {
  const resolvedMinor = minorUnits ?? amountMinor ?? 0;
  const resolvedKind = kind ?? type ?? 'auto';

  const effectiveMinor =
    resolvedKind === 'expense'
      ? -Math.abs(resolvedMinor)
      : resolvedKind === 'income'
        ? Math.abs(resolvedMinor)
        : resolvedMinor;

  const toneClass =
    resolvedKind === 'neutral' || effectiveMinor === 0
      ? 'text-fg'
      : effectiveMinor > 0
        ? 'text-gain'
        : 'text-loss';

  const formatted = formatMoney(effectiveMinor, {
    currency,
    showSign: showSign || resolvedKind === 'income' || resolvedKind === 'expense',
    compact,
    hideDecimals,
  });

  return (
    <span className={cn('tabular-nums font-medium tracking-tight', toneClass, className)}>
      {formatted}
    </span>
  );
}
