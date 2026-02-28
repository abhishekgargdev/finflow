'use client';

import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';

export interface OtpInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  onComplete?: (code: string) => void;
  length?: number;
  disabled?: boolean;
  hasError?: boolean;
  shakeKey?: number;
  autoFocus?: boolean;
  idPrefix?: string;
}

/**
 * 6-digit segmented OTP input supporting auto-advance, backspace navigation,
 * clipboard paste, SMS/authenticator autofill, and error shake feedback.
 */
export function OtpInput({
  value,
  onChange,
  onComplete,
  length = 6,
  disabled = false,
  hasError = false,
  shakeKey = 0,
  autoFocus = true,
  idPrefix = 'otp-digit',
}: OtpInputProps) {
  const prefersReduced = useReducedMotion();
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const completedRef = useRef<string>('');

  const digits = Array.from({ length }, (_, idx) => value[idx] ?? '');

  useEffect(() => {
    if (!autoFocus || disabled) return;
    const timer = window.setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [autoFocus, disabled]);

  const emitChange = (nextDigits: string[]) => {
    const joined = nextDigits.join('').replace(/\D/g, '').slice(0, length);
    onChange(joined);
    if (joined.length === length) {
      if (completedRef.current !== joined) {
        completedRef.current = joined;
        onComplete?.(joined);
      }
    } else {
      completedRef.current = '';
    }
  };

  const handleDigitInput = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...digits];
      next[index] = '';
      emitChange(next);
      return;
    }

    // Handle multi-digit autofill (e.g., browser iOS/Android OTP suggestion)
    if (cleaned.length > 1) {
      const next = Array.from({ length }, (_, idx) => cleaned[idx] ?? digits[idx] ?? '');
      emitChange(next);
      const focusIdx = Math.min(length - 1, cleaned.length - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = cleaned[0];
    emitChange(next);

    if (index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace') {
      if (digits[index]) {
        const next = [...digits];
        next[index] = '';
        emitChange(next);
        event.preventDefault();
      } else if (index > 0) {
        const next = [...digits];
        next[index - 1] = '';
        emitChange(next);
        inputRefs.current[index - 1]?.focus();
        event.preventDefault();
      }
    } else if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowRight' && index < length - 1) {
      event.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!pasted) return;
    event.preventDefault();
    const next = Array.from({ length }, (_, idx) => pasted[idx] ?? '');
    emitChange(next);
    const focusIdx = Math.min(length - 1, pasted.length - 1);
    inputRefs.current[focusIdx]?.focus();
  };

  return (
    <motion.div
      key={shakeKey}
      animate={
        !prefersReduced && shakeKey > 0
          ? { x: [0, -8, 8, -5, 5, 0] }
          : undefined
      }
      transition={{ duration: 0.34, ease: 'easeOut' }}
      className="grid grid-cols-6 gap-2 sm:gap-2.5 w-full min-w-0"
      role="group"
      aria-label="6-digit verification code"
    >
      {digits.map((digit, index) => (
        <input
          key={`${idPrefix}-${index}`}
          ref={(el) => {
            inputRefs.current[index] = el;
          }}
          id={`${idPrefix}-${index}`}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={index === 0 ? length : 1}
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          aria-label={`Digit ${index + 1} of ${length}`}
          aria-invalid={hasError || undefined}
          value={digit}
          disabled={disabled}
          onChange={(event) => handleDigitInput(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={handlePaste}
          onFocus={(event) => event.currentTarget.select()}
          className={cn(
            'w-full min-w-0 h-12 sm:h-13 min-h-[48px] rounded-xl bg-surface border text-center text-lg sm:text-xl font-semibold tabular-nums text-fg transition-all duration-150',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:border-transparent',
            'disabled:cursor-not-allowed disabled:opacity-50',
            hasError
              ? 'border-loss bg-loss-soft/30 focus-visible:ring-loss'
              : digit
                ? 'border-accent/60 bg-accent-soft/20'
                : 'border-line',
          )}
        />
      ))}
    </motion.div>
  );
}
