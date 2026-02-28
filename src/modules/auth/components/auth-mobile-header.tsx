'use client';

import { ArrowLeft, Moon, Sun } from 'lucide-react';
import Link from 'next/link';
import { APP_CONFIG } from '@/constants/app';
import { ROUTES } from '@/constants/routes';
import { useTheme } from '@/providers/theme-provider';

/**
 * Compact header rendered below `lg` viewports so mobile auth screens keep focus on the form.
 */
export function AuthMobileHeader() {
  const { resolvedTheme, toggleTheme } = useTheme();

  return (
    <header className="lg:hidden w-full flex items-center justify-between gap-3 px-4 sm:px-6 pt-4 pb-2 border-b border-line/60 bg-canvas/85 backdrop-blur-md">
      <Link
        href={ROUTES.HOME}
        className="inline-flex items-center gap-2.5 min-h-[44px] min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-xl"
      >
        <span className="h-9 w-9 rounded-xl bg-accent-soft border border-accent/25 text-accent font-bold text-sm flex items-center justify-center shrink-0">
          F
        </span>
        <span className="min-w-0 flex flex-col">
          <span className="text-sm font-semibold tracking-tight text-fg truncate">
            {APP_CONFIG.NAME}
          </span>
          <span className="text-[11px] text-fg-muted truncate">Personal Finance Workspace</span>
        </span>
      </Link>

      <div className="flex items-center gap-1.5 shrink-0">
        <Link
          href={ROUTES.HOME}
          className="inline-flex items-center gap-1 min-h-[44px] px-2.5 text-xs font-medium text-fg-muted hover:text-fg transition-colors rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Home</span>
        </Link>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="h-11 w-11 min-h-[44px] min-w-[44px] rounded-xl border border-line bg-surface flex items-center justify-center text-fg-secondary hover:text-fg hover:border-line-strong transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {resolvedTheme === 'dark' ? (
            <Sun className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
    </header>
  );
}
