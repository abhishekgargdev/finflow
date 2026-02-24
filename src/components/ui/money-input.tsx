'use client';

import { useState } from 'react';
import { CURRENCIES, DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import { fromMinor, parseMoneyInput } from '@/lib/money';
import { cn } from '@/lib/utils';

export interface MoneyInputProps {
  /** Integer minor units (e.g. paise/cents), or null when empty */
  value: number | null;
  onChange: (minorUnits: number | null) => void;
  currency?: CurrencyCode;
  placeholder?: string;
  disabled?: boolean;
  hasError?: boolean;
  id?: string;
  name?: string;
  className?: string;
  /** Permit negative monetary amounts (e.g. credit card balances or balance adjustments) */
  allowNegative?: boolean;
}

/**
 * Controlled currency input that accepts decimal user typing while strictly
 * emitting integer minor units to form state and services.
 */
export function MoneyInput({
  value,
  onChange,
  currency = DEFAULT_CURRENCY,
  placeholder = '0.00',
  disabled = false,
  hasError = false,
  id,
  name,
  className,
  allowNegative = false,
}: MoneyInputProps) {
  const config = CURRENCIES[currency] ?? CURRENCIES[DEFAULT_CURRENCY];
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState('');

  const formattedValue =
    value !== null ? fromMinor(value, currency).toFixed(config.minorUnitDigits) : '';
  const displayValue = focused ? draft : formattedValue;

  const handleChange = (raw: string) => {
    const trimmed = raw.trim();
    const isNegative = allowNegative && trimmed.startsWith('-');
    const cleaned = trimmed.replace(/[^\d.]/g, '');
    const parts = cleaned.split('.');
    const unsigned =
      parts.length > 2
        ? `${parts[0]}.${parts.slice(1).join('')}`
        : parts.length === 2
          ? `${parts[0]}.${parts[1].slice(0, config.minorUnitDigits)}`
          : cleaned;
    const normalized = isNegative ? `-${unsigned}` : unsigned;

    setDraft(normalized);
    if (normalized === '' || normalized === '-') {
      onChange(null);
      return;
    }
    const minor = parseMoneyInput(normalized, currency);
    if (minor !== null) {
      onChange(minor);
    }
  };

  return (
    <div className={cn('relative flex items-center w-full', className)}>
      <span className="pointer-events-none absolute left-3.5 text-sm font-medium text-fg-muted select-none">
        {config.symbol}
      </span>
      <input
        id={id}
        name={name}
        type="text"
        inputMode="decimal"
        value={displayValue}
        disabled={disabled}
        placeholder={placeholder}
        aria-invalid={hasError || undefined}
        onFocus={() => {
          setDraft(formattedValue);
          setFocused(true);
        }}
        onBlur={() => setFocused(false)}
        onChange={(event) => handleChange(event.target.value)}
        className={cn(
          'w-full h-11 min-h-[44px] rounded-xl bg-surface pl-9 pr-14 text-sm text-fg tabular-nums placeholder:text-fg-muted border border-line transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:border-transparent',
          'disabled:cursor-not-allowed disabled:opacity-50',
          hasError && 'border-loss focus-visible:ring-loss',
        )}
      />
      <span className="pointer-events-none absolute right-3.5 text-xs font-medium text-fg-muted select-none">
        {config.code}
      </span>
    </div>
  );
}
