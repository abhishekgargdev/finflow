'use client';

import { ArrowRight, Menu, Moon, Sun, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { APP_CONFIG } from '@/constants/app';
import { ROUTES } from '@/constants/routes';
import { PUBLIC_NAV_LINKS } from '@/content/site';
import { cn } from '@/lib/utils';
import { useTheme } from '@/providers/theme-provider';

export interface PublicNavbarProps {
  isAuthenticated: boolean;
  showPricing: boolean;
}

export function PublicNavbar({ isAuthenticated, showPricing }: PublicNavbarProps) {
  const pathname = usePathname();
  const { resolvedTheme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleLinks = PUBLIC_NAV_LINKS.filter(
    (link) => !link.requiresPricingFlag || showPricing,
  );

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas/82 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Clean single-line brand wordmark */}
        <Link
          href={ROUTES.HOME}
          className="inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight text-fg whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg"
        >
          <span className="h-8 w-8 rounded-lg bg-accent-soft text-accent font-bold text-sm flex items-center justify-center">
            F
          </span>
          <span>{APP_CONFIG.NAME}</span>
        </Link>

        {/* Zone 2: Clean single-line text nav links */}
        <nav aria-label="Public navigation" className="hidden md:flex items-center gap-7">
          {visibleLinks.map((link) => {
            const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'text-sm font-medium whitespace-nowrap shrink-0 transition-colors underline-offset-4 hover:underline',
                  active ? 'text-fg' : 'text-fg-secondary hover:text-fg',
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Actions */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="h-10 w-10 min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-fg-secondary hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="h-[18px] w-[18px]" aria-hidden="true" />
            ) : (
              <Moon className="h-[18px] w-[18px]" aria-hidden="true" />
            )}
          </button>

          {isAuthenticated ? (
            <Link
              href={ROUTES.DASHBOARD}
              className={cn(
                buttonVariants({ variant: 'primary', size: 'sm' }),
                'hidden sm:inline-flex whitespace-nowrap',
              )}
            >
              Open Dashboard
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : (
            <>
              <Link
                href={ROUTES.LOGIN}
                className="hidden sm:inline-flex items-center px-3 h-10 text-sm font-medium text-fg-secondary hover:text-fg transition-colors whitespace-nowrap shrink-0"
              >
                Log in
              </Link>
              <Link
                href={ROUTES.SIGNUP}
                className={cn(
                  buttonVariants({ variant: 'primary', size: 'sm' }),
                  'hidden sm:inline-flex whitespace-nowrap',
                )}
              >
                Get started
              </Link>
            </>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="md:hidden h-11 w-11 min-h-[44px] min-w-[44px] rounded-xl border border-line bg-surface flex items-center justify-center text-fg hover:border-line-strong transition-colors cursor-pointer"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="md:hidden border-t border-line bg-surface/95 backdrop-blur-xl px-4 py-4 space-y-4">
          <nav aria-label="Mobile public navigation" className="flex flex-col space-y-1">
            {visibleLinks.map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    'flex items-center min-h-[44px] px-3 rounded-xl text-sm font-medium transition-colors',
                    active
                      ? 'bg-accent-soft text-accent'
                      : 'text-fg-secondary hover:text-fg hover:bg-surface-subtle',
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
            <Link
              href={ROUTES.BLOG}
              onClick={() => setMobileOpen(false)}
              className="flex items-center min-h-[44px] px-3 rounded-xl text-sm font-medium text-fg-secondary hover:text-fg hover:bg-surface-subtle transition-colors"
            >
              Blog
            </Link>
            <Link
              href={ROUTES.CONTACT}
              onClick={() => setMobileOpen(false)}
              className="flex items-center min-h-[44px] px-3 rounded-xl text-sm font-medium text-fg-secondary hover:text-fg hover:bg-surface-subtle transition-colors"
            >
              Contact
            </Link>
          </nav>

          <div className="pt-3 border-t border-line flex flex-col gap-2">
            {isAuthenticated ? (
              <Link
                href={ROUTES.DASHBOARD}
                onClick={() => setMobileOpen(false)}
                className={cn(buttonVariants({ variant: 'primary', size: 'md' }), 'w-full')}
              >
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link
                  href={ROUTES.SIGNUP}
                  onClick={() => setMobileOpen(false)}
                  className={cn(buttonVariants({ variant: 'primary', size: 'md' }), 'w-full')}
                >
                  Get started free
                </Link>
                <Link
                  href={ROUTES.LOGIN}
                  onClick={() => setMobileOpen(false)}
                  className={cn(buttonVariants({ variant: 'secondary', size: 'md' }), 'w-full')}
                >
                  Log in
                </Link>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}
