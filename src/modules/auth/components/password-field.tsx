'use client';

import { AlertTriangle, Eye, EyeOff, Lock } from 'lucide-react';
import {
  forwardRef,
  useState,
  type FocusEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
} from 'react';
import { Input } from '@/components/ui/input';
import { PasswordStrength } from '@/modules/auth/components/password-strength';

export interface PasswordFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  hasError?: boolean;
  isValid?: boolean;
  showStrength?: boolean;
  showLeadingIcon?: boolean;
}

/**
 * Password field with leading lock icon, show/hide toggle, live Caps Lock warning,
 * paste enabled, and optional PasswordStrength meter.
 */
export const PasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>(
  (
    {
      hasError = false,
      isValid = false,
      showStrength = false,
      showLeadingIcon = true,
      value,
      onKeyDown,
      onKeyUp,
      onBlur,
      ...props
    },
    ref,
  ) => {
    const [visible, setVisible] = useState(false);
    const [capsLockOn, setCapsLockOn] = useState(false);
    const currentValue = typeof value === 'string' ? value : '';

    const handleCapsState = (event: KeyboardEvent<HTMLInputElement>) => {
      if (typeof event.getModifierState === 'function') {
        setCapsLockOn(event.getModifierState('CapsLock'));
      }
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
      handleCapsState(event);
      onKeyDown?.(event);
    };

    const handleKeyUp = (event: KeyboardEvent<HTMLInputElement>) => {
      handleCapsState(event);
      onKeyUp?.(event);
    };

    const handleBlur = (event: FocusEvent<HTMLInputElement>) => {
      setCapsLockOn(false);
      onBlur?.(event);
    };

    return (
      <div className="space-y-2 w-full min-w-0">
        <Input
          ref={ref}
          type={visible ? 'text' : 'password'}
          value={value}
          hasError={hasError}
          isValid={isValid}
          onKeyDown={handleKeyDown}
          onKeyUp={handleKeyUp}
          onBlur={handleBlur}
          leftSlot={showLeadingIcon ? <Lock className="h-4 w-4" /> : undefined}
          rightSlot={
            <button
              type="button"
              onClick={() => setVisible((prev) => !prev)}
              aria-label={visible ? 'Hide password' : 'Show password'}
              aria-pressed={visible}
              className="h-9 w-9 min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
          {...props}
        />

        {capsLockOn ? (
          <p
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-1.5 text-xs text-warning font-medium"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Caps Lock is on</span>
          </p>
        ) : null}

        {showStrength ? <PasswordStrength password={currentValue} /> : null}
      </div>
    );
  },
);

PasswordField.displayName = 'PasswordField';
