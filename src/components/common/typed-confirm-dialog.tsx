'use client';

import { AlertCircle, ShieldAlert } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { fadeIn, scalePop } from '@/lib/motion';

export interface TypedConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  /** Exact phrase the user must type to enable the confirm button (e.g., "DELETE", "WIPE", "RESTORE"). */
  confirmPhrase: string;
  confirmLabel?: string;
  cancelLabel?: string;
  consequences?: string[];
  loading?: boolean;
}

/**
 * High-friction confirmation dialog for irreversible operations (account deletion,
 * permanent purge, full backup restore). Disables confirmation until the exact phrase matches.
 */
export function TypedConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmPhrase,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  consequences,
  loading = false,
}: TypedConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  const [typedValue, setTypedValue] = useState('');
  const [internalLoading, setInternalLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isBusy = loading || internalLoading;
  const phraseMatches = typedValue.trim() === confirmPhrase;

  const handleClose = useCallback(() => {
    setTypedValue('');
    setErrorMessage(null);
    setInternalLoading(false);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    triggerRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 20);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isBusy) {
        event.preventDefault();
        handleClose();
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
    if (!phraseMatches) return;
    setErrorMessage(null);
    setInternalLoading(true);
    try {
      await onConfirm();
      setTypedValue('');
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to complete this action. Please try again.',
      );
    } finally {
      setInternalLoading(false);
    }
  }, [onConfirm, phraseMatches]);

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
            variants={scalePop}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="relative z-10 w-full max-w-md glass-elevated rounded-2xl shadow-float overflow-hidden"
          >
            <div className="px-6 py-5 space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="h-10 w-10 rounded-xl bg-loss-soft text-loss flex items-center justify-center shrink-0">
                  <ShieldAlert className="h-5 w-5" aria-hidden="true" />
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
                      <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-loss shrink-0" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : null}

              <div className="space-y-1.5">
                <label htmlFor={inputId} className="block text-xs font-medium text-fg-secondary">
                  Type <code className="font-mono font-semibold text-fg">{confirmPhrase}</code> to
                  confirm
                </label>
                <Input
                  ref={inputRef}
                  id={inputId}
                  value={typedValue}
                  onChange={(e) => setTypedValue(e.target.value)}
                  placeholder={confirmPhrase}
                  disabled={isBusy}
                  autoComplete="off"
                  className="font-mono"
                />
              </div>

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
              <Button variant="ghost" onClick={handleClose} disabled={isBusy}>
                {cancelLabel}
              </Button>
              <Button
                variant="danger"
                onClick={() => void handleConfirm()}
                disabled={!phraseMatches}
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
