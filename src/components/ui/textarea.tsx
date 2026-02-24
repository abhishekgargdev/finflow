'use client';

import { forwardRef, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, hasError = false, rows = 3, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        rows={rows}
        aria-invalid={hasError || undefined}
        className={cn(
          'w-full rounded-xl bg-surface px-3.5 py-2.5 text-sm text-fg placeholder:text-fg-muted border border-line transition-colors duration-150 resize-y min-h-[88px]',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:border-transparent',
          'disabled:cursor-not-allowed disabled:opacity-50',
          hasError && 'border-loss focus-visible:ring-loss',
          className,
        )}
        {...props}
      />
    );
  },
);

Textarea.displayName = 'Textarea';
