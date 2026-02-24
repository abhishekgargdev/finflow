'use client';

import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { findNavBreadcrumbs } from '@/config/navigation';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';

export interface BreadcrumbsProps {
  className?: string;
}

/**
 * Semantic breadcrumb trail automatically synchronized with central navigation config.
 */
export function Breadcrumbs({ className }: BreadcrumbsProps) {
  const pathname = usePathname();
  if (!pathname || pathname === ROUTES.DASHBOARD) {
    return null;
  }

  const segments = findNavBreadcrumbs(pathname);
  if (segments.length <= 1) {
    return null;
  }

  return (
    <nav aria-label="Breadcrumb" className={cn('mb-3 flex items-center gap-1.5 text-xs', className)}>
      <ol className="flex flex-wrap items-center gap-1.5">
        {segments.map((segment, index) => {
          const isLast = index === segments.length - 1;
          return (
            <li key={`${segment.label}-${index}`} className="inline-flex items-center gap-1.5">
              {index > 0 ? (
                <ChevronRight className="h-3.5 w-3.5 text-fg-muted" aria-hidden="true" />
              ) : null}
              {segment.href && !isLast ? (
                <Link
                  href={segment.href}
                  className="text-fg-muted hover:text-fg transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {segment.label}
                </Link>
              ) : (
                <span
                  aria-current={isLast ? 'page' : undefined}
                  className={cn(isLast ? 'font-medium text-fg' : 'text-fg-muted')}
                >
                  {segment.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
