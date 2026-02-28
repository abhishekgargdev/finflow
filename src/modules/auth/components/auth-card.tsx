'use client';

import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';
import { fadeUp } from '@/lib/motion';
import { cn } from '@/lib/utils';

export interface AuthCardProps {
  children: ReactNode;
  className?: string;
}

/**
 * Glassmorphic auth form surface with subtle animated ambient border highlight.
 */
export function AuthCard({ children, className }: AuthCardProps) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      variants={fadeUp}
      initial={prefersReduced ? false : 'hidden'}
      animate="visible"
      className={cn(
        'relative w-full min-w-0 rounded-2xl p-[1px] bg-gradient-to-br from-accent/30 via-line to-gain/25 shadow-float',
        className,
      )}
    >
      <div className="glass-elevated w-full min-w-0 rounded-[calc(1rem-1px)] p-5 sm:p-7">
        {children}
      </div>
    </motion.div>
  );
}
