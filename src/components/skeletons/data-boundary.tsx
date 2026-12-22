'use client';

import { Inbox } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';
import { EmptyState, type EmptyStateProps } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { useDelayedLoading } from '@/hooks/use-delayed-loading';

export interface DataBoundaryProps<T> {
  /** Whether initial data is loading (no cached data yet). */
  isLoading: boolean;
  /** Optional error object from TanStack Query or http client. */
  error?: unknown;
  /** Resolved payload. */
  data?: T;
  /** Explicit emptiness predicate; defaults to null/undefined or empty array. */
  isEmpty?: (data: T) => boolean;
  /** Retry handler rendered in ErrorState. */
  onRetry?: () => void;
  /** Matching skeleton node rendered while loading. */
  skeleton: ReactNode;
  /** Empty state configuration or custom ReactNode. */
  empty?: ReactNode | (Omit<EmptyStateProps, 'icon'> & { icon?: ReactNode });
  /** Override error title. */
  errorTitle?: string;
  /** Delay before showing skeleton (ms); set 0 to show immediately. */
  delayMs?: number;
  /** Minimum display duration once skeleton appears (ms). */
  minDurationMs?: number;
  /** Render prop receiving guaranteed non-null, non-empty data. */
  children: (data: T) => ReactNode;
}

function defaultIsEmpty(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/**
 * Standard 4-state data boundary: Skeleton (delayed, flicker-free) -> ErrorState -> EmptyState -> Success.
 * Announces state changes politely to screen readers via aria-live and aria-busy.
 */
export function DataBoundary<T>({
  isLoading,
  error,
  data,
  isEmpty,
  onRetry,
  skeleton,
  empty,
  errorTitle = 'Unable to load data',
  delayMs = 150,
  minDurationMs = 300,
  children,
}: DataBoundaryProps<T>) {
  const showSkeleton = useDelayedLoading(isLoading && data === undefined, {
    delayMs,
    minDurationMs,
  });

  if (isLoading && data === undefined) {
    return (
      <div aria-busy="true" aria-live="polite">
        {showSkeleton || delayMs === 0 ? (
          skeleton
        ) : (
          <div className="min-h-[120px]" aria-hidden="true" />
        )}
      </div>
    );
  }

  if (error) {
    const message =
      error instanceof Error ? error.message : 'Something went wrong while loading this section.';
    const rawCode =
      typeof error === 'object' && error !== null && 'code' in error
        ? (error as { code?: unknown }).code
        : undefined;
    const code =
      typeof rawCode === 'string' || typeof rawCode === 'number' ? String(rawCode) : undefined;

    return (
      <div aria-live="assertive">
        <ErrorState
          title={errorTitle}
          message={message}
          errorCode={code || undefined}
          onRetry={onRetry}
        />
      </div>
    );
  }

  const checkEmpty = isEmpty ? data === undefined || isEmpty(data) : defaultIsEmpty(data);

  if (checkEmpty || data === undefined) {
    if (!empty) {
      return (
        <EmptyState
          icon={<Inbox className="h-5 w-5" aria-hidden="true" />}
          title="Nothing here yet"
          description="Records will appear here as soon as you add them."
        />
      );
    }

    if (typeof empty === 'object' && empty !== null && 'title' in empty && 'description' in empty) {
      const cfg = empty;
      return (
        <EmptyState
          icon={cfg.icon}
          illustration={cfg.illustration}
          illustrationTone={cfg.illustrationTone}
          title={cfg.title}
          description={cfg.description}
          actionLabel={cfg.actionLabel}
          onAction={cfg.onAction}
          secondaryActionLabel={cfg.secondaryActionLabel}
          onSecondaryAction={cfg.onSecondaryAction}
          className={cfg.className}
        />
      );
    }

    return <>{empty as ReactNode}</>;
  }

  return <>{children(data)}</>;
}

/**
 * Higher-order helper pairing any component with its matching Skeleton for consistent loading state.
 */
export function withSkeleton<P extends object>(
  Component: ComponentType<P>,
  SkeletonComponent: ComponentType,
): ComponentType<P & { loading?: boolean }> {
  function WithSkeletonWrapper(props: P & { loading?: boolean }) {
    const { loading, ...rest } = props;
    if (loading) {
      return (
        <div aria-busy="true" aria-live="polite">
          <SkeletonComponent />
        </div>
      );
    }
    return <Component {...(rest as P)} />;
  }

  WithSkeletonWrapper.displayName = `withSkeleton(${Component.displayName ?? Component.name ?? 'Component'})`;
  return WithSkeletonWrapper;
}
