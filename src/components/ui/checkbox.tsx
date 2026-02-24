'use client';

import { Check } from 'lucide-react';
import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  description?: string;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, label, description, id, disabled, ...props }, ref) => {
    return (
      <label
        htmlFor={id}
        className={cn(
          'inline-flex items-start gap-3 min-h-[44px] py-2 cursor-pointer select-none',
          disabled && 'opacity-50 cursor-not-allowed',
          className,
        )}
      >
        <span className="relative flex items-center justify-center mt-0.5">
          <input
            ref={ref}
            id={id}
            type="checkbox"
            disabled={disabled}
            className="peer sr-only"
            {...props}
          />
          <span className="h-5 w-5 rounded-md border border-line-strong bg-surface transition-colors peer-checked:bg-accent peer-checked:border-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-canvas flex items-center justify-center">
            <Check
              className="h-3.5 w-3.5 text-accent-fg opacity-0 scale-75 transition-all peer-checked:opacity-100 peer-checked:scale-100"
              strokeWidth={3}
              aria-hidden="true"
            />
          </span>
        </span>
        {(label || description) && (
          <span className="flex flex-col">
            {label ? <span className="text-sm font-medium text-fg leading-5">{label}</span> : null}
            {description ? (
              <span className="text-xs text-fg-muted mt-0.5">{description}</span>
            ) : null}
          </span>
        )}
      </label>
    );
  },
);

Checkbox.displayName = 'Checkbox';
