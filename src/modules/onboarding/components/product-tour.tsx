'use client';

import { ArrowLeft, ArrowRight, Check, Compass, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { PRODUCT_TOUR_STEPS } from '@/constants/onboarding';
import { useUpdateOnboardingMutation } from '@/modules/onboarding/hooks';

const START_TOUR_EVENT = 'finflow:start-tour';

/**
 * Triggers the interactive product tour overlay from any client component (Dashboard, Help, etc.).
 */
export function triggerProductTour(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(START_TOUR_EVENT));
  }
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function measureTarget(selector: string): TargetRect | null {
  if (typeof document === 'undefined') return null;
  const el = document.querySelector(selector);
  if (!(el instanceof HTMLElement)) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return null;
  return {
    top: rect.top,
    left: rect.left,
    width: rect.width,
    height: rect.height,
  };
}

function computeTooltipPosition(
  rect: TargetRect | null,
  placement: 'right' | 'bottom' | 'left' | 'top',
): { top: number; left: number } {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const cardW = Math.min(340, vw - 24);
  const cardH = 210;
  const gap = 16;

  if (!rect) {
    return {
      top: Math.max(24, Math.round((vh - cardH) / 2)),
      left: Math.max(12, Math.round((vw - cardW) / 2)),
    };
  }

  let top = rect.top;
  let left = rect.left;

  if (placement === 'right') {
    left = rect.left + rect.width + gap;
    top = rect.top;
    if (left + cardW > vw - 12) {
      left = Math.max(12, Math.round((vw - cardW) / 2));
      top = Math.min(vh - cardH - 16, rect.top + rect.height + gap);
    }
  } else if (placement === 'left') {
    left = rect.left - cardW - gap;
    top = rect.top - 40;
    if (left < 12) {
      left = Math.max(12, vw - cardW - 16);
      top = Math.max(16, rect.top - cardH - gap);
    }
  } else if (placement === 'bottom') {
    top = rect.top + rect.height + gap;
    left = rect.left;
  } else {
    top = rect.top - cardH - gap;
    left = rect.left;
    if (top < 16) {
      top = Math.min(vh - cardH - 16, rect.top + 24);
    }
  }

  return {
    top: Math.max(16, Math.min(vh - cardH - 16, Math.round(top))),
    left: Math.max(12, Math.min(vw - cardW - 12, Math.round(left))),
  };
}

/**
 * Interactive product tour highlighting key FinFlow workspace areas with keyboard-accessible
 * tooltips, Skip button, and Replay support from Docs & Help.
 */
export function ProductTourOverlay() {
  const prefersReducedMotion = useReducedMotion();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tourParam = searchParams.get('tour');

  const updateMutation = useUpdateOnboardingMutation({ silent: true });

  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);

  const activeStep = PRODUCT_TOUR_STEPS[stepIndex] ?? PRODUCT_TOUR_STEPS[0];

  const syncRect = useCallback(() => {
    if (!open || !activeStep) return;
    setTargetRect(measureTarget(activeStep.targetSelector));
  }, [open, activeStep]);

  // Listen for global replay events
  useEffect(() => {
    const onStart = () => {
      setStepIndex(0);
      setOpen(true);
    };
    window.addEventListener(START_TOUR_EVENT, onStart);
    return () => window.removeEventListener(START_TOUR_EVENT, onStart);
  }, []);

  // Launch when ?tour=1 is present in the URL, then clean query param
  useEffect(() => {
    if (tourParam === '1') {
      const frame = window.requestAnimationFrame(() => {
        setStepIndex(0);
        setOpen(true);
        router.replace(pathname, { scroll: false });
      });
      return () => window.cancelAnimationFrame(frame);
    }
    return undefined;
  }, [tourParam, pathname, router]);

  // Re-measure spotlight target on step change or resize
  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(syncRect);
    window.addEventListener('resize', syncRect);
    window.addEventListener('scroll', syncRect, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', syncRect);
      window.removeEventListener('scroll', syncRect, true);
    };
  }, [open, syncRect]);

  const handleSkip = useCallback(() => {
    setOpen(false);
    updateMutation.mutate({ tourDismissed: true });
  }, [updateMutation]);

  const handleFinish = useCallback(() => {
    setOpen(false);
    updateMutation.mutate({ tourCompleted: true });
  }, [updateMutation]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleSkip();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        if (stepIndex < PRODUCT_TOUR_STEPS.length - 1) {
          setStepIndex((prev) => prev + 1);
        } else {
          handleFinish();
        }
      } else if (event.key === 'ArrowLeft' && stepIndex > 0) {
        event.preventDefault();
        setStepIndex((prev) => prev - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, stepIndex, handleSkip, handleFinish]);

  if (!open || !activeStep) return null;

  const tooltipPos = computeTooltipPosition(targetRect, activeStep.placement);
  const isLast = stepIndex === PRODUCT_TOUR_STEPS.length - 1;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[65]"
        role="dialog"
        aria-modal="true"
        aria-label={`Product tour step ${stepIndex + 1} of ${PRODUCT_TOUR_STEPS.length}`}
      >
        {/* Dimmed backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
          onClick={handleSkip}
          className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
        />

        {/* Highlight ring around target UI area */}
        {targetRect ? (
          <motion.div
            aria-hidden="true"
            initial={false}
            animate={{
              top: Math.max(4, targetRect.top - 6),
              left: Math.max(4, targetRect.left - 6),
              width: targetRect.width + 12,
              height: targetRect.height + 12,
            }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none fixed z-[66] rounded-2xl ring-2 ring-accent shadow-[0_0_0_9999px_rgba(3,7,18,0.45)]"
          />
        ) : null}

        {/* Floating Tooltip Card */}
        <motion.div
          key={activeStep.id}
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.18, ease: [0.16, 1, 0.3, 1] }}
          style={{ top: tooltipPos.top, left: tooltipPos.left }}
          className="fixed z-[67] w-[min(340px,calc(100vw-24px))] rounded-2xl glass-elevated border border-line-strong p-5 shadow-float space-y-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-accent font-medium">
              <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="tabular-nums">
                Tour {stepIndex + 1} of {PRODUCT_TOUR_STEPS.length}
              </span>
            </div>
            <button
              type="button"
              onClick={handleSkip}
              aria-label="Skip product tour"
              className="h-7 w-7 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-base font-semibold text-fg">{activeStep.title}</h3>
            <p className="text-xs text-fg-muted leading-relaxed">{activeStep.description}</p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-line">
            <button
              type="button"
              onClick={handleSkip}
              className="text-xs font-medium text-fg-muted hover:text-fg transition-colors cursor-pointer min-h-[36px] px-2"
            >
              Skip
            </button>

            <div className="flex items-center gap-2">
              {stepIndex > 0 ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
                  onClick={() => setStepIndex((prev) => prev - 1)}
                >
                  Back
                </Button>
              ) : null}

              {isLast ? (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  rightIcon={<Check className="h-3.5 w-3.5" />}
                  onClick={handleFinish}
                >
                  Done
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                  onClick={() => setStepIndex((prev) => prev + 1)}
                >
                  Next
                </Button>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
