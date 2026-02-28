'use client';

import { Check, Circle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { evaluatePasswordStrength } from '@/modules/auth/password-strength';

export interface PasswordStrengthProps {
  password: string;
}

const SCORE_COLORS = ['bg-line', 'bg-loss', 'bg-warning', 'bg-info', 'bg-gain'] as const;

const SCORE_TEXT_COLORS = [
  'text-fg-muted',
  'text-loss',
  'text-warning',
  'text-info',
  'text-gain',
] as const;

/**
 * Live password strength segmented meter and 5-rule requirement checklist.
 */
export function PasswordStrength({ password }: PasswordStrengthProps) {
  if (!password) return null;

  const strength = evaluatePasswordStrength(password);

  return (
    <div className="space-y-2 pt-1" aria-live="polite">
      <div className="flex items-center justify-between gap-2">
        <div className="grid grid-cols-4 gap-1.5 flex-1" aria-hidden="true">
          {[1, 2, 3, 4].map((segment) => (
            <div
              key={segment}
              className={cn(
                'h-1.5 rounded-full transition-colors duration-200',
                strength.score >= segment ? SCORE_COLORS[strength.score] : 'bg-surface-subtle',
              )}
            />
          ))}
        </div>
        <span className={cn('text-xs font-medium shrink-0', SCORE_TEXT_COLORS[strength.score])}>
          {strength.label}
        </span>
      </div>

      <ul className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 gap-x-3 gap-y-1">
        {strength.checks.map((check) => (
          <li
            key={check.id}
            className={cn(
              'inline-flex items-center gap-1.5 text-[11px] transition-colors',
              check.met ? 'text-gain font-medium' : 'text-fg-muted',
            )}
          >
            {check.met ? (
              <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
            ) : (
              <Circle className="h-2.5 w-2.5 shrink-0 opacity-45" aria-hidden="true" />
            )}
            <span>{check.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
