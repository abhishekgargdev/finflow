'use client';

import { useCallback, useEffect } from 'react';
import { useConfirm } from '@/providers/confirm-provider';

export interface UnsavedChangesGuardOptions {
  title?: string;
  description?: string;
  confirmLabel?: string;
}

/**
 * Protects forms with unsaved edits against accidental tab closure (beforeunload)
 * and provides a confirmLeave() guard for drawer/modal dismissal or programmatic navigation.
 */
export function useUnsavedChangesGuard(
  isDirty: boolean,
  options: UnsavedChangesGuardOptions = {},
) {
  const { confirm } = useConfirm();

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const confirmLeave = useCallback(async (): Promise<boolean> => {
    if (!isDirty) return true;
    return confirm({
      title: options.title ?? 'Discard unsaved changes?',
      description:
        options.description ??
        'You have unsaved edits on this form. Leaving now will discard them.',
      confirmLabel: options.confirmLabel ?? 'Discard changes',
      cancelLabel: 'Keep editing',
      variant: 'warning',
    });
  }, [confirm, isDirty, options.confirmLabel, options.description, options.title]);

  return { confirmLeave };
}
