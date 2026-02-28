'use client';

import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface InlineAlertProps {
  variant?: 'error' | 'warning' | 'info' | 'success';
  title?: string;
  message: string;
  countdownSeconds?: number;
  action?: ReactNode;
  className?: string;
}

const VARIANT_CLASSES = {
  error: 'bg-loss-soft text-loss border-loss/30',
  warning: 'bg-warning-soft text-warning border-warning/35',
  info: 'bg-info-soft text-info border-info/30',
  success: 'bg-gain-soft text-gain border-gain/30',
} as const;

const VARIANT_ICONS = {
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
  success: CheckCircle2,
} as const;

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  if (mins <= 0) return `${secs}s`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

/**
 * Accessible inline alert supporting live countdown timers and contextual recovery actions.
 */
export function InlineAlert({
  variant = 'error',
  title,
  message,
  countdownSeconds,
  action,
  className,
}: InlineAlertProps) {
  const prefersReduced = useReducedMotion();
  const Icon = VARIANT_ICONS[variant];
  const [prevSeed, setPrevSeed] = useState(countdownSeconds);
  const [remaining, setRemaining] = useState<number>(countdownSeconds ?? 0);

  if (prevSeed !== countdownSeconds) {
    setPrevSeed(countdownSeconds);
    setRemaining(countdownSeconds ?? 0);
  }

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = window.setInterval(() => {
      setRemaining((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [remaining]);

  return (
    <motion.div
      role="alert"
      aria-live="polite"
      initial={prefersReduced ? false : { opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        'w-full min-w-0 rounded-xl border px-3.5 py-3 text-xs flex items-start gap-2.5',
        VARIANT_CLASSES[variant],
        className,
      )}
    >
      <Icon className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-1.5">
        {title ? <p className="font-semibold leading-snug">{title}</p> : null}
        <p className="leading-relaxed opacity-95">{message}</p>
        {countdownSeconds !== undefined && countdownSeconds > 0 ? (
          <p className="font-medium tabular-nums">
            {remaining > 0
              ? `Try again in ${formatDuration(remaining)}`
              : 'Cooldown finished. You can try signing in again.'}
          </p>
        ) : null}
        {action ? <div className="pt-1">{action}</div> : null}
      </div>
    </motion.div>
  );
}
