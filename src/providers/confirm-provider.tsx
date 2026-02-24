'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ConfirmDialog, type ConfirmDialogVariant } from '@/components/common/confirm-dialog';
import { TypedConfirmDialog } from '@/components/common/typed-confirm-dialog';

export interface ConfirmRequest {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmDialogVariant;
  icon?: ReactNode;
  consequences?: string[];
  /** Optional async handler executed inside the dialog before resolving true. */
  onConfirm?: () => void | Promise<void>;
}

export interface TypedConfirmRequest {
  title: string;
  description: string;
  confirmPhrase: string;
  confirmLabel?: string;
  cancelLabel?: string;
  consequences?: string[];
  onConfirm?: () => void | Promise<void>;
}

interface ConfirmContextValue {
  confirm: (request: ConfirmRequest) => Promise<boolean>;
  confirmTyped: (request: TypedConfirmRequest) => Promise<boolean>;
}

const ConfirmContext = createContext<ConfirmContextValue | null>(null);

/**
 * Global promise-based confirmation dialog provider mounted once at the root layout.
 * Eliminates boilerplate dialog state across feature modules and replaces native window.confirm.
 */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [standardReq, setStandardReq] = useState<ConfirmRequest | null>(null);
  const [typedReq, setTypedReq] = useState<TypedConfirmRequest | null>(null);
  const resolverRef = useRef<((accepted: boolean) => void) | null>(null);

  const settle = useCallback((accepted: boolean) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setStandardReq(null);
    setTypedReq(null);
    resolve?.(accepted);
  }, []);

  const confirm = useCallback((request: ConfirmRequest): Promise<boolean> => {
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setTypedReq(null);
      setStandardReq(request);
    });
  }, []);

  const confirmTyped = useCallback((request: TypedConfirmRequest): Promise<boolean> => {
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setStandardReq(null);
      setTypedReq(request);
    });
  }, []);

  const value = useMemo(() => ({ confirm, confirmTyped }), [confirm, confirmTyped]);

  return (
    <ConfirmContext.Provider value={value}>
      {children}

      <ConfirmDialog
        open={Boolean(standardReq)}
        onClose={() => settle(false)}
        onConfirm={async () => {
          if (standardReq?.onConfirm) {
            await standardReq.onConfirm();
          }
          settle(true);
        }}
        title={standardReq?.title ?? ''}
        description={standardReq?.description ?? ''}
        confirmLabel={standardReq?.confirmLabel}
        cancelLabel={standardReq?.cancelLabel}
        variant={standardReq?.variant ?? 'danger'}
        icon={standardReq?.icon}
        consequences={standardReq?.consequences}
      />

      <TypedConfirmDialog
        open={Boolean(typedReq)}
        onClose={() => settle(false)}
        onConfirm={async () => {
          if (typedReq?.onConfirm) {
            await typedReq.onConfirm();
          }
          settle(true);
        }}
        title={typedReq?.title ?? ''}
        description={typedReq?.description ?? ''}
        confirmPhrase={typedReq?.confirmPhrase ?? 'DELETE'}
        confirmLabel={typedReq?.confirmLabel}
        cancelLabel={typedReq?.cancelLabel}
        consequences={typedReq?.consequences}
      />
    </ConfirmContext.Provider>
  );
}

/**
 * Returns promise-based confirm() and confirmTyped() helpers powered by the root ConfirmProvider.
 */
export function useConfirm(): ConfirmContextValue {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error('useConfirm must be used within ConfirmProvider');
  }
  return ctx;
}
