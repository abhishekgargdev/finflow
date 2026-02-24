'use client';

import { useCallback, useMemo, useState, type ReactNode, type UIEvent } from 'react';
import { cn } from '@/lib/utils';

export interface VirtualizedListProps<T> {
  items: readonly T[];
  /** Fixed row height in pixels. */
  itemHeight: number;
  /** Visible viewport height in pixels. */
  height: number;
  /** Extra rows rendered above and below viewport for smooth scrolling. */
  overscan?: number;
  getKey: (item: T, index: number) => string;
  renderItem: (item: T, index: number) => ReactNode;
  className?: string;
}

/**
 * Zero-dependency windowed list for large datasets (200+ rows) keeping DOM node count small
 * and scrolling locked at 60fps.
 */
export function VirtualizedList<T>({
  items,
  itemHeight,
  height,
  overscan = 6,
  getKey,
  renderItem,
  className,
}: VirtualizedListProps<T>) {
  const [scrollTop, setScrollTop] = useState(0);

  const handleScroll = useCallback((event: UIEvent<HTMLDivElement>) => {
    setScrollTop(event.currentTarget.scrollTop);
  }, []);

  const { startIndex, endIndex, totalHeight } = useMemo(() => {
    const visibleCount = Math.ceil(height / itemHeight);
    const start = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
    const end = Math.min(items.length, start + visibleCount + overscan * 2);
    return {
      startIndex: start,
      endIndex: end,
      totalHeight: items.length * itemHeight,
    };
  }, [height, itemHeight, items.length, overscan, scrollTop]);

  const visibleItems = items.slice(startIndex, endIndex);

  return (
    <div
      onScroll={handleScroll}
      style={{ height: `${height}px` }}
      className={cn('relative overflow-y-auto will-change-scroll', className)}
    >
      <div style={{ height: `${totalHeight}px`, position: 'relative' }}>
        {visibleItems.map((item, offset) => {
          const index = startIndex + offset;
          return (
            <div
              key={getKey(item, index)}
              style={{
                position: 'absolute',
                top: `${index * itemHeight}px`,
                left: 0,
                right: 0,
                height: `${itemHeight}px`,
              }}
            >
              {renderItem(item, index)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
