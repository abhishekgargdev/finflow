'use client';

import { ArrowLeft, Moon, Sun } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ROUTES } from '@/constants/routes';
import { AUTH_PAGE_COPY, type AuthIllustrationKind, type AuthPageKey } from '@/content/auth';
import { cn } from '@/lib/utils';
import { AuthBrandPanel } from '@/modules/auth/components/auth-brand-panel';
import { AuthCard } from '@/modules/auth/components/auth-card';
import { AuthFooterLinks } from '@/modules/auth/components/auth-footer-links';
import { AuthHeader } from '@/modules/auth/components/auth-header';
import { AuthMobileHeader } from '@/modules/auth/components/auth-mobile-header';
import { useTheme } from '@/providers/theme-provider';

export interface AuthShellProps {
  pageKey?: AuthPageKey;
  title?: string;
  subtitle?: string;
  heroHeading?: string;
  heroDescription?: string;
  illustration?: AuthIllustrationKind;
  maxWidth?: 'md' | 'lg';
  footer?: ReactNode;
  children: ReactNode;
}

/**
 * Single top-level auth split layout. Must be mounted once per auth route (never nested inside forms).
 */
export function AuthShell({
  pageKey = 'login',
  title,
  subtitle,
  heroHeading,
  heroDescription,
  illustration,
  maxWidth,
  footer,
  children,
}: AuthShellProps) {
  const { resolvedTheme, toggleTheme } = useTheme();
  const copy = AUTH_PAGE_COPY[pageKey];

  const resolvedTitle = title ?? copy.cardTitle;
  const resolvedSubtitle = subtitle ?? copy.cardSubtitle;
  const resolvedHeroHeading = heroHeading ?? copy.heroHeadline;
  const resolvedHeroDescription = heroDescription ?? copy.heroSubheadline;
  const resolvedIllustration = illustration ?? copy.illustration;
  const resolvedWidth = maxWidth ?? copy.maxWidth;

  return (
    <div className="min-h-dvh w-full grid grid-cols-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] bg-canvas text-fg">
      <AuthBrandPanel headline={resolvedHeroHeading} subheadline={resolvedHeroDescription} />

      <main className="flex flex-col min-h-dvh min-w-0 w-full">
        <AuthMobileHeader />

        <div className="hidden lg:flex items-center justify-between gap-4 px-8 xl:px-12 pt-6">
          <Link
            href={ROUTES.HOME}
            className="inline-flex items-center gap-1.5 min-h-[44px] text-xs font-medium text-fg-muted hover:text-fg transition-colors rounded-lg px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Home</span>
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

        <div className="flex-1 flex items-center justify-center px-4 py-6 sm:px-8 lg:px-10 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div
            className={cn(
              'w-full min-w-0 mx-auto space-y-5',
              resolvedWidth === 'lg' ? 'max-w-lg' : 'max-w-md',
            )}
          >
            <AuthHeader
              title={resolvedTitle}
              subtitle={resolvedSubtitle}
              illustration={resolvedIllustration}
            />

            <AuthCard>{children}</AuthCard>

            <AuthFooterLinks primary={footer} />
          </div>
        </div>
      </main>
    </div>
  );
}
