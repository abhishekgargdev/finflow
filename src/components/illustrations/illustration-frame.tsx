'use client';

import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type IllustrationFrameSize = 'sm' | 'md' | 'lg';
export type IllustrationFrameTone = 'accent' | 'gain' | 'loss' | 'warning' | 'info';

export interface IllustrationFrameProps {
  children: ReactNode;
  size?: IllustrationFrameSize;
  tone?: IllustrationFrameTone;
  floating?: boolean;
  className?: string;
}

const FRAME_SIZE_CLASSES: Record<IllustrationFrameSize, string> = {
  sm: 'p-3 rounded-2xl',
  md: 'p-5 rounded-3xl',
  lg: 'p-7 rounded-[2rem]',
};

const GLOW_TONE_CLASSES: Record<IllustrationFrameTone, string> = {
  accent: 'from-accent/20 via-info/12 to-transparent',
  gain: 'from-gain/20 via-accent/10 to-transparent',
  loss: 'from-loss/18 via-warning/10 to-transparent',
  warning: 'from-warning/20 via-accent/10 to-transparent',
  info: 'from-info/20 via-accent/10 to-transparent',
};

const BORDER_TONE_CLASSES: Record<IllustrationFrameTone, string> = {
  accent: 'border-accent/20',
  gain: 'border-gain/25',
  loss: 'border-loss/25',
  warning: 'border-warning/25',
  info: 'border-info/25',
};

/**
 * Consistent soft-glow presentation frame for FinFlow flat-gradient SVG artwork.
 * Applies floating motion only when enabled and prefers-reduced-motion is unset.
 */
export function IllustrationFrame({
  children,
  size = 'md',
  tone = 'accent',
  floating = true,
  className,
}: IllustrationFrameProps) {
  const prefersReducedMotion = useReducedMotion();
  const shouldFloat = floating && !prefersReducedMotion;

  return (
    <div
      className={cn(
        'relative inline-flex items-center justify-center border bg-surface-subtle/60 backdrop-blur-md overflow-hidden shrink-0',
        FRAME_SIZE_CLASSES[size],
        BORDER_TONE_CLASSES[tone],
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-0 bg-gradient-to-br opacity-90',
          GLOW_TONE_CLASSES[tone],
        )}
      />
      <motion.div
        className="relative flex items-center justify-center"
        animate={shouldFloat ? { y: [0, -4, 0] } : undefined}
        transition={
          shouldFloat
            ? {
                duration: 4.5,
                repeat: Infinity,
                ease: 'easeInOut',
              }
            : undefined
        }
      >
        {children}
      </motion.div>
    </div>
  );
}
