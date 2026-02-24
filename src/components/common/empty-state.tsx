import type { ReactNode } from 'react';
import {
  Illustration,
  IllustrationFrame,
  type IllustrationFrameTone,
  type IllustrationKey,
} from '@/components/illustrations';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface EmptyStateProps {
  icon?: ReactNode;
  illustration?: IllustrationKey;
  illustrationTone?: IllustrationFrameTone;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  className?: string;
}

export function EmptyState({
  icon,
  illustration,
  illustrationTone = 'accent',
  title,
  description,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center py-12 px-6 rounded-2xl border border-dashed border-line',
        className,
      )}
    >
      {illustration ? (
        <IllustrationFrame size="sm" tone={illustrationTone} floating={false} className="mb-4">
          <Illustration name={illustration} size="sm" decorative animated={false} />
        </IllustrationFrame>
      ) : icon ? (
        <div className="h-12 w-12 rounded-2xl bg-surface-subtle text-fg-muted flex items-center justify-center mb-4">
          {icon}
        </div>
      ) : (
        <IllustrationFrame size="sm" tone="accent" floating={false} className="mb-4">
          <Illustration name="emptyBox" size="sm" decorative animated={false} />
        </IllustrationFrame>
      )}
      <h3 className="text-base font-semibold text-fg">{title}</h3>
      <p className="text-sm text-fg-muted mt-1.5 max-w-sm leading-relaxed">{description}</p>
      {(actionLabel && onAction) || (secondaryActionLabel && onSecondaryAction) ? (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          {actionLabel && onAction ? (
            <Button onClick={onAction} size="sm">
              {actionLabel}
            </Button>
          ) : null}
          {secondaryActionLabel && onSecondaryAction ? (
            <Button variant="secondary" onClick={onSecondaryAction} size="sm">
              {secondaryActionLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
