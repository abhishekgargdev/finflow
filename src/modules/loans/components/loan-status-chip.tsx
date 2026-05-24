'use client';

import { AlertTriangle, CheckCircle2, Clock, Hourglass } from 'lucide-react';
import { LOAN_STATUS_LABELS, type LoanStatus } from '@/constants/loans';
import { cn } from '@/lib/utils';

const STATUS_STYLE: Record<LoanStatus, { textClass: string; Icon: typeof Clock }> = {
  active: {
    textClass: 'text-accent bg-accent/10 border-accent/25',
    Icon: Clock,
  },
  partial: {
    textClass: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/25',
    Icon: Hourglass,
  },
  overdue: {
    textClass: 'text-loss bg-loss/10 border-loss/25',
    Icon: AlertTriangle,
  },
  closed: {
    textClass: 'text-gain bg-gain/10 border-gain/25',
    Icon: CheckCircle2,
  },
};

/**
 * Accessible loan status indicator combining semantic color, icon, and explicit text label.
 */
export function LoanStatusChip({
  status,
  daysOverdue = 0,
  className,
}: {
  status: LoanStatus;
  daysOverdue?: number;
  className?: string;
}) {
  const { textClass, Icon } = STATUS_STYLE[status];
  const label =
    status === 'overdue' && daysOverdue > 0
      ? `Overdue · ${daysOverdue}d`
      : LOAN_STATUS_LABELS[status];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0',
        textClass,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
