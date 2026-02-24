'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface LazyRenderProps {
  /** Content rendered once the container enters or nears the viewport. */
  children: ReactNode;
  /** Matching skeleton displayed before the section enters the viewport. */
  skeleton: ReactNode;
  /** Minimum height CSS class or pixel height to prevent layout shift (CLS 0). */
  minHeight?: string | number;
  /** Pre-warm distance before the viewport edge. */
  rootMargin?: string;
  className?: string;
}

/**
 * Defers mounting heavy below-the-fold widgets (charts, tables) until they approach the viewport,
 * holding reserved height and rendering a matching skeleton in the meantime.
 */
export function LazyRender({
  children,
  skeleton,
  minHeight = 280,
  rootMargin = '180px',
  className,
}: LazyRenderProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (mounted) return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setMounted(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setMounted(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [mounted, rootMargin]);

  const style =
    !mounted && typeof minHeight === 'number'
      ? { minHeight: `${minHeight}px` }
      : !mounted && typeof minHeight === 'string'
        ? { minHeight }
        : undefined;

  return (
    <div ref={containerRef} style={style} className={cn(className)}>
      {mounted ? children : skeleton}
    </div>
  );
}
