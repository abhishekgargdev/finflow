'use client';

import { EyeOff, GripVertical } from 'lucide-react';
import { motion } from 'motion/react';
import { Suspense, type DragEvent, type ReactNode } from 'react';
import { ErrorBoundary } from '@/components/common/error-boundary';
import { ErrorState } from '@/components/common/error-state';
import { Tooltip } from '@/components/ui/tooltip';
import type { DashboardWidgetId } from '@/constants/dashboard';
import { staggerItem } from '@/lib/motion';
import { cn } from '@/lib/utils';

export interface WidgetFrameProps {
  widgetId: DashboardWidgetId;
  title: string;
  subtitle?: string;
  headerRight?: ReactNode;
  colSpanClass: string;
  loading?: boolean;
  skeleton?: ReactNode;
  error?: string | null;
  onRetry?: () => void;
  onHide?: (widgetId: DashboardWidgetId) => void;
  dragging?: boolean;
  dragOver?: boolean;
  onDragStart?: (widgetId: DashboardWidgetId, event: DragEvent<HTMLDivElement>) => void;
  onDragOver?: (widgetId: DashboardWidgetId, event: DragEvent<HTMLDivElement>) => void;
  onDrop?: (widgetId: DashboardWidgetId, event: DragEvent<HTMLDivElement>) => void;
  onDragEnd?: () => void;
  frameless?: boolean;
  children: ReactNode;
}

export function WidgetFrame({
  widgetId,
  title,
  subtitle,
  headerRight,
  colSpanClass,
  loading = false,
  skeleton,
  error = null,
  onRetry,
  onHide,
  dragging = false,
  dragOver = false,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  frameless = false,
  children,
}: WidgetFrameProps) {
  return (
    <motion.section
      layout
      variants={staggerItem}
      aria-label={title}
      draggable={Boolean(onDragStart)}
      onDragStart={(event) =>
        onDragStart?.(widgetId, event as unknown as DragEvent<HTMLDivElement>)
      }
      onDragOver={(event) => {
        event.preventDefault();
        onDragOver?.(widgetId, event as unknown as DragEvent<HTMLDivElement>);
      }}
      onDrop={(event) => {
        event.preventDefault();
        onDrop?.(widgetId, event as unknown as DragEvent<HTMLDivElement>);
      }}
      onDragEnd={onDragEnd}
      className={cn(
        colSpanClass,
        'min-w-0 transition-all duration-150',
        dragging && 'opacity-60 scale-[0.99]',
        dragOver && 'ring-2 ring-accent/70 rounded-2xl',
      )}
    >
      <ErrorBoundary>
        {frameless ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                {onDragStart ? (
                  <span
                    aria-hidden="true"
                    className="cursor-grab active:cursor-grabbing text-fg-muted hover:text-fg p-1 -ml-1 rounded-md"
                  >
                    <GripVertical className="h-4 w-4" />
                  </span>
                ) : null}
                <h2 className="text-sm font-semibold text-fg truncate">{title}</h2>
                {subtitle ? (
                  <span className="hidden sm:inline text-xs text-fg-muted truncate">
                    · {subtitle}
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {headerRight}
                {onHide ? (
                  <Tooltip content={`Hide ${title}`}>
                    <button
                      type="button"
                      onClick={() => onHide(widgetId)}
                      aria-label={`Hide ${title} widget`}
                      className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer"
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                    </button>
                  </Tooltip>
                ) : null}
              </div>
            </div>
            {loading && skeleton ? (
              <div aria-busy="true" aria-live="polite">{skeleton}</div>
            ) : error ? (
              <ErrorState title={`Could not load ${title}`} message={error} onRetry={onRetry} />
            ) : (
              <Suspense fallback={skeleton ?? null}>{children}</Suspense>
            )}
          </div>
        ) : (
          <div className="glass-panel rounded-2xl p-5 h-full flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-1.5 min-w-0">
                {onDragStart ? (
                  <span
                    aria-hidden="true"
                    title="Drag to reorder widget"
                    className="cursor-grab active:cursor-grabbing text-fg-muted hover:text-fg p-1 -ml-1.5 mt-0.5 rounded-md shrink-0"
                  >
                    <GripVertical className="h-4 w-4" />
                  </span>
                ) : null}
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-fg truncate">{title}</h2>
                  {subtitle ? (
                    <p className="text-xs text-fg-muted mt-0.5 truncate">{subtitle}</p>
                  ) : null}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {headerRight}
                {onHide ? (
                  <Tooltip content={`Hide ${title}`}>
                    <button
                      type="button"
                      onClick={() => onHide(widgetId)}
                      aria-label={`Hide ${title} widget`}
                      className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer"
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                    </button>
                  </Tooltip>
                ) : null}
              </div>
            </div>

            <div className="flex-1 min-w-0">
              {loading && skeleton ? (
                <div aria-busy="true" aria-live="polite">{skeleton}</div>
              ) : error ? (
                <ErrorState title={`Could not load ${title}`} message={error} onRetry={onRetry} />
              ) : (
                <Suspense fallback={skeleton ?? null}>{children}</Suspense>
              )}
            </div>
          </div>
        )}
      </ErrorBoundary>
    </motion.section>
  );
}
