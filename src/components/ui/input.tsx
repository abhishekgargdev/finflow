'use client';

import { Check } from 'lucide-react';
import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  leftSlot?: ReactNode;
  rightSlot?: ReactNode;
  hasError?: boolean;
  isValid?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    { className, leftSlot, rightSlot, hasError = false, isValid = false, type = 'text', ...props },
    ref,
  ) => {
    const showValidTick = isValid && !hasError;

    return (
      <div className="relative flex items-center w-full min-w-0">
        {leftSlot ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted flex items-center justify-center"
          >
            {leftSlot}
          </span>
        ) : null}
        <input
          ref={ref}
          type={type}
          aria-invalid={hasError || undefined}
          className={cn(
            'w-full min-w-0 h-11 min-h-[44px] rounded-xl bg-surface px-3.5 text-sm text-fg placeholder:text-fg-muted border border-line transition-colors duration-150',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:border-transparent',
            'disabled:cursor-not-allowed disabled:opacity-50',
            hasError && 'border-loss focus-visible:ring-loss',
            showValidTick && 'border-gain/60',
            leftSlot && 'pl-10',
            rightSlot && showValidTick ? 'pr-16' : rightSlot || showValidTick ? 'pr-10' : null,
            className,
          )}
          {...props}
        />
        {showValidTick || rightSlot ? (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5 text-fg-muted">
            {showValidTick ? (
              <Check className="h-4 w-4 text-gain shrink-0" aria-hidden="true" />
            ) : null}
            {rightSlot}
          </span>
        ) : null}
      </div>
    );
  },
);

Input.displayName = 'Input';
