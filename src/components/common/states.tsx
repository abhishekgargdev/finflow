'use client';

import { RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Illustration, IllustrationFrame } from '@/components/illustrations';
import { Button } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';
import { ErrorState } from './error-state';

export function NotFoundState({
  title = 'Page not found',
  description = 'The page or record you requested does not exist or may have been moved.',
  href = ROUTES.DASHBOARD,
  actionLabel = 'Back to Dashboard',
  className,
}: {
  title?: string;
  description?: string;
  href?: string;
  actionLabel?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center py-14 px-6 rounded-2xl border border-line bg-surface',
        className,
      )}
    >
      <IllustrationFrame size="sm" tone="accent" className="mb-4">
        <Illustration name="searchNotFound" size="sm" decorative />
      </IllustrationFrame>
      <p className="text-xs font-mono uppercase tracking-wider text-fg-muted">404</p>
      <h2 className="text-lg font-semibold text-fg mt-1">{title}</h2>
      <p className="text-sm text-fg-muted mt-1.5 max-w-sm leading-relaxed">{description}</p>
      <Link
        href={href}
        className="mt-5 inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl bg-accent text-accent-fg text-sm font-medium hover:bg-accent-hover transition-colors"
      >
        {actionLabel}
      </Link>
    </div>
  );
}

export function ForbiddenState({
  title = 'Access restricted',
  description = 'Your current account role does not have permission to view this resource.',
  href = ROUTES.DASHBOARD,
  className,
}: {
  title?: string;
  description?: string;
  href?: string;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center text-center py-14 px-6 rounded-2xl border border-line bg-surface',
        className,
      )}
    >
      <IllustrationFrame size="sm" tone="warning" className="mb-4">
        <Illustration name="forbidden" size="sm" decorative />
      </IllustrationFrame>
      <p className="text-xs font-mono uppercase tracking-wider text-fg-muted">403</p>
      <h2 className="text-lg font-semibold text-fg mt-1">{title}</h2>
      <p className="text-sm text-fg-muted mt-1.5 max-w-sm leading-relaxed">{description}</p>
      <Link
        href={href}
        className="mt-5 inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl border border-line bg-surface-subtle text-sm font-medium text-fg hover:border-line-strong transition-colors"
      >
        Return to Dashboard
      </Link>
    </div>
  );
}

export function OfflineState({
  onRetry,
  className,
}: {
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col items-center justify-center text-center py-14 px-6 rounded-2xl border border-line bg-surface',
        className,
      )}
    >
      <IllustrationFrame size="sm" tone="warning" className="mb-4">
        <Illustration name="offline" size="sm" decorative />
      </IllustrationFrame>
      <h2 className="text-lg font-semibold text-fg">You are currently offline</h2>
      <p className="text-sm text-fg-muted mt-1.5 max-w-sm leading-relaxed">
        Reconnect to load live balances and charts. Transactions added offline will queue and sync
        automatically.
      </p>
      {onRetry ? (
        <Button
          variant="secondary"
          size="sm"
          onClick={onRetry}
          leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
          className="mt-5"
        >
          Check connection
        </Button>
      ) : null}
    </div>
  );
}

export function MaintenanceState({
  etaLabel,
  className,
}: {
  etaLabel?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col items-center justify-center text-center py-14 px-6 rounded-2xl border border-line bg-surface',
        className,
      )}
    >
      <IllustrationFrame size="sm" tone="info" className="mb-4">
        <Illustration name="maintenance" size="sm" decorative />
      </IllustrationFrame>
      <h2 className="text-lg font-semibold text-fg">Scheduled maintenance in progress</h2>
      <p className="text-sm text-fg-muted mt-1.5 max-w-sm leading-relaxed">
        We are applying a quick database and security upgrade. Your data is safe and unchanged.
        {etaLabel ? ` Estimated completion: ${etaLabel}.` : ''}
      </p>
    </div>
  );
}

interface BoundaryProps {
  children: ReactNode;
  title?: string;
  fallback?: ReactNode;
  onError?: (error: Error, info: ErrorInfo) => void;
}

interface BoundaryState {
  hasError: boolean;
  error: Error | null;
}

/**
 * Widget-level ErrorBoundary isolating crashes so one broken chart/card never takes down a page.
 */
export class SectionErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  constructor(props: BoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onError?.(error, info);
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, error: null });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <ErrorState
          title={this.props.title ?? 'This widget failed to render'}
          message={
            this.state.error?.message ||
            'An unexpected rendering error occurred inside this section.'
          }
          errorCode="WIDGET_RENDER_ERROR"
          onRetry={this.handleReset}
        />
      );
    }

    return this.props.children;
  }
}

/**
 * Layout/root-level ErrorBoundary providing a full recovery card.
 */
export class RootErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  constructor(props: BoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onError?.(error, info);
  }

  private handleReload = (): void => {
    this.setState({ hasError: false, error: null });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60dvh] flex items-center justify-center p-6">
          <ErrorState
            title={this.props.title ?? 'Something went wrong'}
            message={
              this.state.error?.message ||
              'FinFlow encountered an unexpected error. Retry to recover your session.'
            }
            errorCode="APP_BOUNDARY_ERROR"
            onRetry={this.handleReload}
            className="max-w-md w-full"
          />
        </div>
      );
    }

    return this.props.children;
  }
}
