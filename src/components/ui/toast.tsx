'use client';

import {
  AlertCircle,
  CheckCircle2,
  Info,
  Loader2,
  TriangleAlert,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, type PanInfo } from 'motion/react';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { fadeUp } from '@/lib/motion';
import { cn } from '@/lib/utils';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info' | 'loading';

export interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
  actionLabel?: string;
  onAction?: () => void;
  /** Optional deduplication key; matching active toasts update in place instead of stacking. */
  dedupeKey?: string;
}

export interface ToastPromiseMessages<T> {
  loading: string;
  success: string | ((data: T) => string);
  error: string | ((error: unknown) => string);
}

interface ToastRecord extends ToastInput {
  id: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  toast: ((input: ToastInput) => string) & {
    promise: <T>(promise: Promise<T>, messages: ToastPromiseMessages<T>) => Promise<T>;
  };
  updateToast: (id: string, patch: Partial<ToastInput>) => void;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const MAX_VISIBLE_TOASTS = 4;

const ICON_MAP: Record<ToastVariant, typeof Info> = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: TriangleAlert,
  info: Info,
  loading: Loader2,
};

const TONE_MAP: Record<ToastVariant, string> = {
  success: 'text-gain',
  error: 'text-loss',
  warning: 'text-warning',
  info: 'text-info',
  loading: 'text-accent animate-spin',
};

const toastTimers = new Map<string, ReturnType<typeof setTimeout>>();

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastRecord[]>([]);
  const itemsRef = useRef<ToastRecord[]>([]);

  const clearTimer = useCallback((id: string) => {
    const existing = toastTimers.get(id);
    if (existing) {
      clearTimeout(existing);
      toastTimers.delete(id);
    }
  }, []);

  const dismiss = useCallback(
    (id: string) => {
      clearTimer(id);
      setItems((prev) => {
        const next = prev.filter((item) => item.id !== id);
        itemsRef.current = next;
        return next;
      });
    },
    [clearTimer],
  );

  const scheduleAutoDismiss = useCallback(
    (id: string, variant: ToastVariant, durationMs?: number, hasAction?: boolean) => {
      clearTimer(id);
      if (variant === 'loading') return;
      const ms = durationMs ?? (hasAction ? 6500 : 4200);
      if (ms <= 0) return;
      const timer = setTimeout(() => dismiss(id), ms);
      toastTimers.set(id, timer);
    },
    [clearTimer, dismiss],
  );

  const updateToast = useCallback(
    (id: string, patch: Partial<ToastInput>) => {
      setItems((prev) => {
        const next = prev.map((item) => {
          if (item.id !== id) return item;
          const nextVariant = patch.variant ?? item.variant;
          scheduleAutoDismiss(
            id,
            nextVariant,
            patch.durationMs,
            Boolean(patch.onAction ?? item.onAction),
          );
          return { ...item, ...patch, variant: nextVariant };
        });
        itemsRef.current = next;
        return next;
      });
    },
    [scheduleAutoDismiss],
  );

  const pushToast = useCallback(
    (input: ToastInput): string => {
      const variant: ToastVariant = input.variant ?? 'info';
      const dedupeSignature = input.dedupeKey ?? `${variant}:${input.title}`;
      const match = itemsRef.current.find(
        (item) => (item.dedupeKey ?? `${item.variant}:${item.title}`) === dedupeSignature,
      );
      const resolvedId = match ? match.id : crypto.randomUUID();

      setItems((prev) => {
        const existing = prev.find((item) => item.id === resolvedId);
        const next = existing
          ? prev.map((item) =>
              item.id === resolvedId ? { ...item, ...input, id: resolvedId, variant } : item,
            )
          : [...prev.slice(-(MAX_VISIBLE_TOASTS - 1)), { ...input, id: resolvedId, variant }];
        itemsRef.current = next;
        return next;
      });

      scheduleAutoDismiss(resolvedId, variant, input.durationMs, Boolean(input.onAction));
      return resolvedId;
    },
    [scheduleAutoDismiss],
  );

  const toastWithPromise = useMemo(() => {
    const callable = (input: ToastInput): string => pushToast(input);
    const promiseHelper = async <T,>(
      promise: Promise<T>,
      messages: ToastPromiseMessages<T>,
    ): Promise<T> => {
      const id = pushToast({
        title: messages.loading,
        variant: 'loading',
      });
      try {
        const result = await promise;
        const successTitle =
          typeof messages.success === 'function' ? messages.success(result) : messages.success;
        updateToast(id, {
          title: successTitle,
          variant: 'success',
        });
        return result;
      } catch (err) {
        const errorTitle =
          typeof messages.error === 'function' ? messages.error(err) : messages.error;
        updateToast(id, {
          title: errorTitle,
          variant: 'error',
        });
        throw err;
      }
    };
    return Object.assign(callable, { promise: promiseHelper });
  }, [pushToast, updateToast]);

  const value = useMemo(
    () => ({ toast: toastWithPromise, updateToast, dismiss }),
    [toastWithPromise, updateToast, dismiss],
  );

  const handleDragEnd = useCallback(
    (id: string, _event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
      if (Math.abs(info.offset.x) > 80) {
        dismiss(id);
      }
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-[80] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      >
        <AnimatePresence initial={false}>
          {items.map((item) => {
            const Icon = ICON_MAP[item.variant];
            return (
              <motion.div
                key={item.id}
                role={item.variant === 'error' ? 'alert' : 'status'}
                variants={fadeUp}
                initial="hidden"
                animate="visible"
                exit="exit"
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.45}
                onDragEnd={(event, info) => handleDragEnd(item.id, event, info)}
                className="pointer-events-auto glass-elevated rounded-2xl p-4 shadow-float flex items-start gap-3 touch-pan-y"
              >
                <Icon
                  className={cn('h-5 w-5 shrink-0 mt-0.5', TONE_MAP[item.variant])}
                  aria-hidden="true"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-fg leading-snug">{item.title}</p>
                  {item.description ? (
                    <p className="text-xs text-fg-muted mt-0.5 leading-relaxed">
                      {item.description}
                    </p>
                  ) : null}
                  {item.actionLabel && item.onAction ? (
                    <button
                      type="button"
                      onClick={() => {
                        item.onAction?.();
                        dismiss(item.id);
                      }}
                      className="mt-2 text-xs font-semibold text-accent hover:underline cursor-pointer"
                    >
                      {item.actionLabel}
                    </button>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  aria-label="Dismiss notification"
                  className="h-7 w-7 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle shrink-0 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
