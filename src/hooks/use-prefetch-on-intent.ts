'use client';

import { useCallback, useRef } from 'react';

/**
 * Triggers a one-shot prefetch callback on hover or keyboard focus intent
 * (e.g., warming a detail query or route chunk before click).
 */
export function usePrefetchOnIntent(prefetchFn: () => void | Promise<void>) {
  const triggeredRef = useRef(false);

  const trigger = useCallback(() => {
    if (triggeredRef.current) return;
    triggeredRef.current = true;
    void prefetchFn();
  }, [prefetchFn]);

  return {
    onMouseEnter: trigger,
    onFocus: trigger,
  };
}
