'use client';

import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';
import { SMOOTH_EASE } from '@/lib/motion';
import { cn } from '@/lib/utils';

export interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  yOffset?: number;
}

/**
 * Viewport-triggered subtle reveal using compositor-only transform/opacity properties.
 * Immediately renders static content when prefers-reduced-motion is active.
 */
export function ScrollReveal({
  children,
  className,
  delay = 0,
  yOffset = 16,
}: ScrollRevealProps) {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: yOffset }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.42, delay, ease: SMOOTH_EASE }}
      className={cn(className)}
    >
      {children}
    </motion.div>
  );
}
