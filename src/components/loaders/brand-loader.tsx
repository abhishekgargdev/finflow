'use client';

import { Sparkles } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import { APP_CONFIG } from '@/constants/app';

const SESSION_KEY = 'finflow:brand-loader-seen';
const MIN_VISIBLE_MS = 400;

export interface BrandLoaderProps {
  /** Optional tagline shown under the FinFlow wordmark. */
  tagline?: string;
  /** Override sessionStorage guard (used by /dev/ui-states gallery preview). */
  forceVisible?: boolean;
  /** Optional callback when manually closed in preview mode. */
  onDismiss?: () => void;
}

/**
 * Full-screen branded first-load loader.
 * Shown once per browser session (sessionStorage flag), visible for at least 400ms,
 * and fades smoothly away once hydrated. Never appears on client navigations.
 */
export function BrandLoader({
  tagline = 'Clarity for every rupee, goal, and account',
  forceVisible = false,
  onDismiss,
}: BrandLoaderProps) {
  const prefersReducedMotion = useReducedMotion();
  const [visible, setVisible] = useState<boolean>(() => {
    if (forceVisible) return true;
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(SESSION_KEY) !== '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (forceVisible || !visible) return;

    const timer = window.setTimeout(() => {
      try {
        window.sessionStorage.setItem(SESSION_KEY, '1');
      } catch {
        // Ignore private browsing storage restrictions
      }
      setVisible(false);
    }, MIN_VISIBLE_MS);

    return () => window.clearTimeout(timer);
  }, [visible, forceVisible]);

  const isShown = forceVisible || visible;

  return (
    <AnimatePresence>
      {isShown ? (
        <motion.div
          role="status"
          aria-live="polite"
          aria-label={`Loading ${APP_CONFIG.NAME}`}
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: 'easeOut' }}
          onClick={forceVisible ? onDismiss : undefined}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-canvas px-6"
        >
          <div className="relative flex items-center justify-center">
            <motion.div
              aria-hidden="true"
              animate={prefersReducedMotion ? undefined : { rotate: 360 }}
              transition={
                prefersReducedMotion
                  ? undefined
                  : { duration: 1.4, repeat: Infinity, ease: 'linear' }
              }
              className="h-20 w-20 rounded-full border-2 border-transparent border-t-accent border-r-accent-secondary shadow-glow"
            />
            <div className="absolute flex h-13 w-13 items-center justify-center rounded-2xl bg-accent-soft text-accent border border-line">
              <Sparkles className="h-6 w-6" aria-hidden="true" />
            </div>
          </div>

          <p className="mt-5 text-lg font-semibold tracking-tight text-fg">{APP_CONFIG.NAME}</p>
          {tagline ? <p className="mt-1 text-xs text-fg-muted text-center max-w-xs">{tagline}</p> : null}
          {forceVisible && onDismiss ? (
            <p className="mt-6 text-xs text-accent">Click anywhere to dismiss preview</p>
          ) : null}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
