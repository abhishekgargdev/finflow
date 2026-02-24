'use client';

import { AlertTriangle, MessageSquareWarning, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SUPPORT_EVENTS } from '@/constants/support';
import { cn } from '@/lib/utils';

export interface ErrorStateProps {
  title?: string;
  message?: string;
  errorCode?: string;
  onRetry?: () => void;
  showReportAction?: boolean;
  onReport?: () => void;
  className?: string;
}

export function ErrorState({
  title = 'Unable to load data',
  message = 'Something went wrong while fetching this section. Please try again.',
  errorCode,
  onRetry,
  showReportAction = true,
  onReport,
  className,
}: ErrorStateProps) {
  const handleReport = () => {
    if (onReport) {
      onReport();
      return;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(SUPPORT_EVENTS.OPEN_FEEDBACK));
    }
  };

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center text-center py-10 px-6 rounded-2xl border border-line bg-surface',
        className,
      )}
    >
      <div className="h-12 w-12 rounded-2xl bg-loss-soft text-loss flex items-center justify-center mb-4">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-fg">{title}</h3>
      <p className="text-sm text-fg-muted mt-1.5 max-w-sm leading-relaxed">{message}</p>
      {errorCode ? (
        <p className="mt-2 font-mono text-[11px] text-fg-muted">Code: {errorCode}</p>
      ) : null}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        {onRetry ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={onRetry}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
          >
            Retry
          </Button>
        ) : null}
        {showReportAction ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={handleReport}
            leftIcon={<MessageSquareWarning className="h-3.5 w-3.5" />}
          >
            Report problem
          </Button>
        ) : null}
      </div>
    </div>
  );
}
