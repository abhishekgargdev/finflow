'use client';

import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Button } from '@/components/ui/button';
import { fadeIn, scalePop } from '@/lib/motion';

export type ConfirmDialogVariant = 'danger' | 'warning' | 'info' | 'success' | 'primary';

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmDialogVariant;
  icon?: ReactNode;
  /** Bullet summary of irreversible side-effects displayed before confirmation. */
  consequences?: string[];
  loading?: boolean;
}

const VARIANT_STYLES: Record<
  ConfirmDialogVariant,
  { badge: string; button: 'danger' | 'primary'; DefaultIcon: typeof AlertTriangle }
> = {
  danger: {
    badge: 'bg-loss-soft text-loss',
    button: 'danger',
    DefaultIcon: ShieldAlert,
  },
  warning: {
    badge: 'bg-warning-soft text-warning',
    button: 'primary',
    DefaultIcon: AlertTriangle,
  },
  info: {
    badge: 'bg-info-soft text-info',
    button: 'primary',
    DefaultIcon: Info,
  },
  success: {
    badge: 'bg-gain-soft text-gain',
    button: 'primary',
    DefaultIcon: CheckCircle2,
  },
  primary: {
    badge: 'bg-accent-soft text-accent',
    button: 'primary',
    DefaultIcon: AlertTriangle,
  },
};

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  );
}

/**
 * Accessible alertdialog with focus trap, Escape cancellation, focus restoration,
 * async onConfirm loading state, inline error surface, and optional consequence summary.
 */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  icon,
  consequences,
  loading = false,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  const [internalLoading, setInternalLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isBusy = loading || internalLoading;
  const style = VARIANT_STYLES[variant];
  const DefaultIcon = style.DefaultIcon;

  const handleClose = useCallback(() => {
    setErrorMessage(null);
    setInternalLoading(false);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    triggerRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Focus the safe Cancel button first on destructive dialogs
    const focusTimer = window.setTimeout(() => {
      cancelBtnRef.current?.focus();
    }, 10);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!isBusy) {
          event.preventDefault();
          handleClose();
        }
        return;
      }

      if (event.key === 'Tab' && panelRef.current) {
        const focusables = getFocusableElements(panelRef.current);
        if (focusables.length === 0) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (event.shiftKey) {
          if (document.activeElement === first || !panelRef.current.contains(document.activeElement)) {
            event.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !panelRef.current.contains(document.activeElement)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      triggerRef.current?.focus();
    };
  }, [open, isBusy, handleClose]);

  const handleConfirm = useCallback(async () => {
    setErrorMessage(null);
    setInternalLoading(true);
    try {
      await onConfirm();
      setErrorMessage(null);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to complete this action. Please try again.';
      setErrorMessage(message);
    } finally {
      setInternalLoading(false);
    }
  }, [onConfirm]);

  return (
    <AnimatePresence>
      {open ? (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={descId}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4"
        >
          <motion.div
            variants={fadeIn}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={isBusy ? undefined : handleClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
          />

          <motion.div
            ref={panelRef}
            variants={scalePop}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="relative z-10 w-full max-w-md glass-elevated rounded-2xl shadow-float overflow-hidden"
          >
            <div className="px-6 py-5 space-y-4">
              <div className="flex items-start gap-3.5">
                <div
                  className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${style.badge}`}
                >
                  {icon ?? <DefaultIcon className="h-5 w-5" aria-hidden="true" />}
                </div>
                <div className="min-w-0">
                  <h2 id={titleId} className="text-base font-semibold text-fg">
                    {title}
                  </h2>
                  <p id={descId} className="text-sm text-fg-muted mt-1.5 leading-relaxed">
                    {description}
                  </p>
                </div>
              </div>

              {consequences && consequences.length > 0 ? (
                <ul className="rounded-xl border border-line bg-surface-subtle/60 px-4 py-3 space-y-1.5 text-xs text-fg-secondary">
                  {consequences.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-fg-muted shrink-0" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : null}

              {errorMessage ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-loss/35 bg-loss-soft/60 px-3.5 py-2.5 text-xs text-loss"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              ) : null}
            </div>

            <div className="px-6 py-4 border-t border-line flex items-center justify-end gap-2.5">
              <Button
                ref={cancelBtnRef}
                variant="ghost"
                onClick={handleClose}
                disabled={isBusy}
              >
                {cancelLabel}
              </Button>
              <Button
                variant={style.button}
                onClick={() => void handleConfirm()}
                loading={isBusy}
              >
                {confirmLabel}
              </Button>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
