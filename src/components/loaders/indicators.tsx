'use client';

import { useIsFetching } from '@tanstack/react-query';
import { CheckCircle2, Circle, Loader2, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { useDelayedLoading } from '@/hooks/use-delayed-loading';
import { cn } from '@/lib/utils';

/**
 * Subtle global background-sync indicator shown only when TanStack Query is actively fetching
 * for longer than 250ms, avoiding flicker on instant cached transitions.
 */
export function GlobalFetchIndicator({ className }: { className?: string }) {
  const isFetching = useIsFetching();
  const visible = useDelayedLoading(isFetching > 0, { delayMs: 250, minDurationMs: 350 });

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'fixed bottom-20 lg:bottom-5 right-4 z-40 inline-flex items-center gap-2 rounded-xl border border-line bg-surface/95 backdrop-blur-md px-3 py-1.5 text-xs text-fg-secondary shadow-float pointer-events-none',
        className,
      )}
    >
      <Loader2 className="h-3.5 w-3.5 animate-spin text-accent shrink-0" aria-hidden="true" />
      <span>Syncing…</span>
    </div>
  );
}

export interface InlineLoaderProps {
  label?: string;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

/**
 * Inline spinner for buttons, badges, search inputs, and compact actions.
 */
export function InlineLoader({ label, size = 'sm', className }: InlineLoaderProps) {
  const iconClass =
    size === 'xs' ? 'h-3.5 w-3.5' : size === 'md' ? 'h-5 w-5' : 'h-4 w-4';

  return (
    <span
      role="status"
      aria-live="polite"
      className={cn('inline-flex items-center gap-2 text-fg-secondary', className)}
    >
      <Loader2 className={cn(iconClass, 'animate-spin text-accent shrink-0')} aria-hidden="true" />
      {label ? <span className="text-xs sm:text-sm">{label}</span> : null}
    </span>
  );
}

export interface SectionLoaderProps {
  label?: string;
  minHeightClass?: string;
  className?: string;
}

/**
 * Centered loader for modals, drawers, and compact embedded panels.
 */
export function SectionLoader({
  label = 'Loading…',
  minHeightClass = 'min-h-[180px]',
  className,
}: SectionLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(
        'flex flex-col items-center justify-center gap-2.5 text-center p-6',
        minHeightClass,
        className,
      )}
    >
      <Loader2 className="h-6 w-6 animate-spin text-accent" aria-hidden="true" />
      <p className="text-xs font-medium text-fg-muted">{label}</p>
    </div>
  );
}

export interface InfiniteScrollLoaderProps {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
  label?: string;
}

/**
 * IntersectionObserver-driven sentinel triggering pagination automatically when scrolled into view.
 */
export function InfiniteScrollLoader({
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  label = 'Loading more records…',
}: InfiniteScrollLoaderProps) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!hasNextPage || isFetchingNextPage) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          onLoadMore();
        }
      },
      { rootMargin: '160px' },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, onLoadMore]);

  if (!hasNextPage && !isFetchingNextPage) return null;

  return (
    <div ref={sentinelRef} className="flex items-center justify-center py-4">
      {isFetchingNextPage ? <InlineLoader label={label} /> : <span className="h-2" aria-hidden="true" />}
    </div>
  );
}

export interface LoadMoreButtonProps {
  hasMore: boolean;
  loading: boolean;
  onClick: () => void;
  label?: string;
  className?: string;
}

/**
 * Accessible explicit pagination trigger button with built-in loading state.
 */
export function LoadMoreButton({
  hasMore,
  loading,
  onClick,
  label = 'Load more',
  className,
}: LoadMoreButtonProps) {
  if (!hasMore) return null;

  return (
    <div className={cn('flex justify-center pt-4', className)}>
      <Button variant="secondary" size="md" loading={loading} onClick={onClick}>
        {label}
      </Button>
    </div>
  );
}

export interface FormSubmitOverlayProps {
  active: boolean;
  label?: string;
}

/**
 * Overlay blocking double-submits while a form submission is in progress.
 * Place inside a `relative` form container.
 */
export function FormSubmitOverlay({ active, label = 'Saving changes…' }: FormSubmitOverlayProps) {
  if (!active) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="absolute inset-0 z-20 flex items-center justify-center rounded-2xl bg-surface/70 backdrop-blur-[2px]"
    >
      <div className="inline-flex items-center gap-2.5 rounded-xl border border-line bg-surface px-4 py-2.5 shadow-float">
        <Loader2 className="h-4 w-4 animate-spin text-accent shrink-0" aria-hidden="true" />
        <span className="text-sm font-medium text-fg">{label}</span>
      </div>
    </div>
  );
}

export interface UploadProgressProps {
  fileName: string;
  progress: number;
  statusLabel?: string;
  onCancel?: () => void;
  className?: string;
}

/**
 * Real-progress upload bar with percentage readout and optional cancel button.
 */
export function UploadProgress({
  fileName,
  progress,
  statusLabel,
  onCancel,
  className,
}: UploadProgressProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`Uploading ${fileName}`}
      className={cn('rounded-xl border border-line bg-surface-subtle/60 p-4 space-y-2.5', className)}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-fg truncate">{fileName}</p>
          <p className="text-xs text-fg-muted">
            {statusLabel ?? (clamped >= 100 ? 'Processing file…' : 'Uploading…')}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-semibold tabular-nums text-fg">{clamped}%</span>
          {onCancel && clamped < 100 ? (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancel upload"
              className="h-8 w-8 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
      <div className="h-2 w-full rounded-full bg-surface overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-accent to-accent-secondary transition-[width] duration-150"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

export interface ProcessingStep {
  id: string;
  label: string;
  status: 'pending' | 'active' | 'done';
}

export interface ProcessingStateProps {
  title: string;
  description?: string;
  steps: ProcessingStep[];
  onCancel?: () => void;
  className?: string;
}

/**
 * Multi-step status panel for long-running imports, report generation, or AI workflows.
 */
export function ProcessingState({
  title,
  description,
  steps,
  onCancel,
  className,
}: ProcessingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn('glass-panel rounded-2xl p-5 sm:p-6 space-y-4', className)}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-fg">{title}</h3>
          {description ? <p className="text-xs text-fg-muted mt-0.5">{description}</p> : null}
        </div>
        {onCancel ? (
          <Button variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>

      <ol className="space-y-2.5">
        {steps.map((step) => (
          <li key={step.id} className="flex items-center gap-2.5 text-sm">
            {step.status === 'done' ? (
              <CheckCircle2 className="h-4 w-4 text-gain shrink-0" aria-hidden="true" />
            ) : step.status === 'active' ? (
              <Loader2 className="h-4 w-4 animate-spin text-accent shrink-0" aria-hidden="true" />
            ) : (
              <Circle className="h-4 w-4 text-fg-muted/50 shrink-0" aria-hidden="true" />
            )}
            <span
              className={cn(
                step.status === 'active'
                  ? 'text-fg font-medium'
                  : step.status === 'done'
                    ? 'text-fg-secondary'
                    : 'text-fg-muted',
              )}
            >
              {step.label}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
