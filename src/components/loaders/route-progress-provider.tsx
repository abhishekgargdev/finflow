'use client';

import { useIsMutating } from '@tanstack/react-query';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

interface RouteProgressContextValue {
  start: () => void;
  done: () => void;
  active: boolean;
}

const RouteProgressContext = createContext<RouteProgressContextValue>({
  start: () => undefined,
  done: () => undefined,
  active: false,
});

export function useRouteProgress(): RouteProgressContextValue {
  return useContext(RouteProgressContext);
}

function RouteChangeListener({ onRouteSettled }: { onRouteSettled: () => void }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams?.toString() ?? '';

  useEffect(() => {
    onRouteSettled();
  }, [pathname, searchKey, onRouteSettled]);

  return null;
}

/**
 * Slim gradient top progress bar that reacts to internal link clicks,
 * Next.js route changes, long-running TanStack mutations, and manual start()/done() calls.
 */
export function RouteProgressProvider({ children }: { children: ReactNode }) {
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const trickleRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);
  const mutationDelayRef = useRef<number | null>(null);
  const activeCountRef = useRef(0);
  const isMutating = useIsMutating();

  const clearTimers = useCallback(() => {
    if (trickleRef.current !== null) {
      window.clearInterval(trickleRef.current);
      trickleRef.current = null;
    }
    if (finishTimerRef.current !== null) {
      window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
  }, []);

  const start = useCallback(() => {
    activeCountRef.current += 1;
    clearTimers();
    setVisible(true);
    setProgress((prev) => (prev > 18 ? prev : 22));

    trickleRef.current = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 88) return prev;
        const step = prev < 50 ? 9 : prev < 75 ? 4 : 1.5;
        return Math.min(88, prev + step);
      });
    }, 180);
  }, [clearTimers]);

  const done = useCallback(() => {
    activeCountRef.current = Math.max(0, activeCountRef.current - 1);
    if (activeCountRef.current > 0) return;

    clearTimers();
    setProgress(100);
    finishTimerRef.current = window.setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 220);
  }, [clearTimers]);

  const forceComplete = useCallback(() => {
    activeCountRef.current = 0;
    clearTimers();
    setVisible((wasVisible) => {
      if (!wasVisible) return false;
      setProgress(100);
      finishTimerRef.current = window.setTimeout(() => {
        setVisible(false);
        setProgress(0);
      }, 220);
      return true;
    });
  }, [clearTimers]);

  // Listen to internal anchor clicks to start progress immediately on navigation intent
  useEffect(() => {
    const onDocumentClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.hasAttribute('download')) return;

      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) {
        return;
      }

      try {
        const nextUrl = new URL(anchor.href, window.location.href);
        if (nextUrl.origin !== window.location.origin) return;
        const sameDestination =
          nextUrl.pathname === window.location.pathname &&
          nextUrl.search === window.location.search;
        if (sameDestination) return;
        start();
      } catch {
        // Ignore invalid URL strings
      }
    };

    document.addEventListener('click', onDocumentClick, { capture: true });
    return () => document.removeEventListener('click', onDocumentClick, { capture: true });
  }, [start]);

  // Show slim bar if a mutation runs longer than 450ms
  useEffect(() => {
    if (isMutating > 0) {
      mutationDelayRef.current = window.setTimeout(() => {
        start();
      }, 450);
    } else {
      if (mutationDelayRef.current !== null) {
        window.clearTimeout(mutationDelayRef.current);
        mutationDelayRef.current = null;
      }
      if (activeCountRef.current > 0) {
        done();
      }
    }

    return () => {
      if (mutationDelayRef.current !== null) {
        window.clearTimeout(mutationDelayRef.current);
        mutationDelayRef.current = null;
      }
    };
  }, [isMutating, start, done]);

  useEffect(() => clearTimers, [clearTimers]);

  const contextValue = useMemo(
    () => ({ start, done, active: visible }),
    [start, done, visible],
  );

  return (
    <RouteProgressContext.Provider value={contextValue}>
      <Suspense fallback={null}>
        <RouteChangeListener onRouteSettled={forceComplete} />
      </Suspense>
      {visible ? (
        <div
          aria-hidden="true"
          className="fixed top-0 left-0 right-0 z-[95] h-[2.5px] pointer-events-none bg-transparent"
        >
          <div
            className="h-full bg-gradient-to-r from-accent via-accent-secondary to-gain transition-[width,opacity] duration-200 ease-out shadow-glow"
            style={{ width: `${progress}%` }}
          />
        </div>
      ) : null}
      {children}
    </RouteProgressContext.Provider>
  );
}
