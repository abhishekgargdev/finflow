'use client';

import type { ReactNode } from 'react';
import {
  Controller,
  type Control,
  type ControllerFieldState,
  type ControllerRenderProps,
  type FieldPath,
  type FieldValues,
} from 'react-hook-form';
import { cn } from '@/lib/utils';

export interface FormFieldProps<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues>,
> {
  control: Control<TFieldValues>;
  name: TName;
  label?: string;
  description?: string;
  hint?: string;
  required?: boolean;
  className?: string;
  render: (params: {
    field: ControllerRenderProps<TFieldValues, TName>;
    fieldState: ControllerFieldState;
    hasError: boolean;
    id: string;
  }) => ReactNode;
}

/**
 * React Hook Form + Zod field wrapper providing consistent labels,
 * accessibility IDs, helper text, and validation error messaging.
 */
export function FormField<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues>,
>({
  control,
  name,
  label,
  description,
  hint,
  required = false,
  className,
  render,
}: FormFieldProps<TFieldValues, TName>) {
  const id = `field-${String(name)}`;
  const helperText = description ?? hint;

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const errorMessage = fieldState.error?.message;
        const hasError = Boolean(errorMessage);

        return (
          <div className={cn('space-y-1.5', className)}>
            {label ? (
              <label htmlFor={id} className="block text-xs font-medium text-fg-secondary">
                {label}
                {required ? (
                  <span className="text-loss ml-0.5" aria-hidden="true">
                    *
                  </span>
                ) : null}
              </label>
            ) : null}

            {render({ field, fieldState, hasError, id })}

            {errorMessage ? (
              <p role="alert" className="text-xs text-loss">
                {errorMessage}
              </p>
            ) : helperText ? (
              <p className="text-xs text-fg-muted">{helperText}</p>
            ) : null}
          </div>
        );
      }}
    />
  );
}

export interface FieldWrapperProps {
  label?: string;
  htmlFor?: string;
  description?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Controlled field wrapper matching FormField styling for non-RHF interactive forms.
 */
export function FieldWrapper({
  label,
  htmlFor,
  description,
  hint,
  error,
  required = false,
  className,
  children,
}: FieldWrapperProps) {
  const helperText = description ?? hint;
  return (
    <div className={cn('space-y-1.5', className)}>
      {label ? (
        <label htmlFor={htmlFor} className="block text-xs font-medium text-fg-secondary">
          {label}
          {required ? (
            <span className="text-loss ml-0.5" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
      ) : null}

      {children}

      {error ? (
        <p role="alert" className="text-xs text-loss">
          {error}
        </p>
      ) : helperText ? (
        <p className="text-xs text-fg-muted">{helperText}</p>
      ) : null}
    </div>
  );
}
