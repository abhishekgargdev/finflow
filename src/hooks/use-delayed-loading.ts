'use client';

import { useEffect, useRef, useState } from 'react';

export interface DelayedLoadingOptions {
  /** Wait this many milliseconds before revealing the loader (avoids flash on fast loads). */
  delayMs?: number;
  /** Once revealed, keep the loader visible for at least this many milliseconds (avoids flicker). */
  minDurationMs?: number;
}

/**
 * Delays showing a skeleton/spinner for fast requests (default 150ms) and ensures
 * once visible it remains onscreen for at least minDurationMs (default 300ms).
 */
export function useDelayedLoading(
  isLoading: boolean,
  options: DelayedLoadingOptions = {},
): boolean {
  const { delayMs = 150, minDurationMs = 300 } = options;
  const [visible, setVisible] = useState(false);
  const shownAtRef = useRef<number | null>(null);

  useEffect(() => {
    let timerId: ReturnType<typeof setTimeout> | null = null;

    if (isLoading) {
      if (!visible) {
        timerId = setTimeout(() => {
          shownAtRef.current = Date.now();
          setVisible(true);
        }, delayMs);
      }
    } else if (visible) {
      const elapsed = shownAtRef.current ? Date.now() - shownAtRef.current : minDurationMs;
      const remaining = Math.max(0, minDurationMs - elapsed);
      if (remaining === 0) {
        shownAtRef.current = null;
        timerId = setTimeout(() => setVisible(false), 0);
      } else {
        timerId = setTimeout(() => {
          shownAtRef.current = null;
          setVisible(false);
        }, remaining);
      }
    }

    return () => {
      if (timerId !== null) clearTimeout(timerId);
    };
  }, [isLoading, visible, delayMs, minDurationMs]);

  return visible;
}
