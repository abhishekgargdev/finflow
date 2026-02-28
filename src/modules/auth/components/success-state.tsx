'use client';

import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import type { AuthIllustrationKind } from '@/content/auth';
import { cn } from '@/lib/utils';
import { AuthIllustration } from '@/modules/auth/components/auth-illustration';

export interface SuccessStateProps {
  illustration?: AuthIllustrationKind;
  title: string;
  description: ReactNode;
  celebrate?: boolean;
  redirectSeconds?: number;
  redirectLabel?: string;
  onRedirect?: () => void;
  actions?: ReactNode;
  className?: string;
}

const CONFETTI_OFFSETS = [
  { x: -46, y: -32, color: 'bg-gain' },
  { x: 44, y: -28, color: 'bg-accent' },
  { x: -32, y: 24, color: 'bg-info' },
  { x: 36, y: 26, color: 'bg-warning' },
  { x: 0, y: -44, color: 'bg-gain' },
  { x: -56, y: 2, color: 'bg-accent' },
  { x: 54, y: 4, color: 'bg-info' },
] as const;

/**
 * Reusable auth success state with animated emblem, optional subtle celebration burst,
 * and optional auto-redirect countdown.
 */
export function SuccessState({
  illustration = 'check',
  title,
  description,
  celebrate = false,
  redirectSeconds,
  redirectLabel = 'Redirecting automatically in',
  onRedirect,
  actions,
  className,
}: SuccessStateProps) {
  const prefersReduced = useReducedMotion();
  const [prevSeed, setPrevSeed] = useState(redirectSeconds);
  const [remaining, setRemaining] = useState<number>(redirectSeconds ?? 0);

  if (prevSeed !== redirectSeconds) {
    setPrevSeed(redirectSeconds);
    setRemaining(redirectSeconds ?? 0);
  }

  useEffect(() => {
    if (!redirectSeconds || remaining <= 0) return;
    const timer = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          onRedirect?.();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [redirectSeconds, remaining, onRedirect]);

  return (
    <div className={cn('relative text-center space-y-4 py-2', className)}>
      <div className="relative inline-flex items-center justify-center">
        {celebrate && !prefersReduced
          ? CONFETTI_OFFSETS.map((dot, idx) => (
              <motion.span
                key={idx}
                aria-hidden="true"
                initial={{ opacity: 0.9, scale: 0.6, x: 0, y: 0 }}
                animate={{ opacity: 0, scale: 1.15, x: dot.x, y: dot.y }}
                transition={{ duration: 0.9, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] }}
                className={cn('pointer-events-none absolute h-2 w-2 rounded-full', dot.color)}
              />
            ))
          : null}
        <AuthIllustration kind={illustration} size="md" />
      </div>

      <div className="space-y-1.5">
        <h3 className="text-base font-semibold text-fg [text-wrap:balance]">{title}</h3>
        <div className="text-sm text-fg-muted leading-relaxed">{description}</div>
      </div>

      {redirectSeconds && remaining > 0 ? (
        <p className="text-xs font-medium text-accent tabular-nums" aria-live="polite">
          {redirectLabel} {remaining}s…
        </p>
      ) : null}

      {actions ? (
        <div className="flex flex-col gap-2.5 pt-1 w-full">{actions}</div>
      ) : null}
    </div>
  );
}
