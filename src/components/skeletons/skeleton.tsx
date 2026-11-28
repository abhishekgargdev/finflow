import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export const skeletonVariants = cva('skeleton-shimmer block shrink-0', {
  variants: {
    variant: {
      text: 'h-4 w-full rounded-md',
      title: 'h-6 w-2/3 rounded-lg',
      avatar: 'h-10 w-10 rounded-full',
      circle: 'h-10 w-10 rounded-full',
      rect: 'h-24 w-full rounded-xl',
      button: 'h-11 w-28 rounded-xl',
      badge: 'h-6 w-16 rounded-md',
      chart: 'h-64 w-full rounded-2xl',
    },
  },
  defaultVariants: {
    variant: 'rect',
  },
});

export interface SkeletonProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof skeletonVariants> {
  /** Render multiple stacked text lines when variant="text". */
  lines?: number;
}

/**
 * Base CSS-variable shimmer Skeleton primitive.
 * Automatically adapts to dark/light themes and degrades to a static tint under prefers-reduced-motion.
 */
export function Skeleton({ className, variant, lines, ...props }: SkeletonProps) {
  if (lines && lines > 1) {
    return (
      <div className={cn('space-y-2', className)} aria-hidden="true">
        {Array.from({ length: lines }).map((_, idx) => (
          <div
            key={idx}
            className={cn(
              skeletonVariants({ variant: variant ?? 'text' }),
              idx === lines - 1 ? 'w-3/4' : 'w-full',
            )}
          />
        ))}
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={cn(
        variant ? skeletonVariants({ variant }) : 'rounded-lg skeleton-shimmer',
        className,
      )}
      {...props}
    />
  );
}
