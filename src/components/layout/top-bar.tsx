'use client';

import {
  Check,
  Keyboard,
  LifeBuoy,
  LogOut,
  MessageSquarePlus,
  Moon,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sun,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PWAInstallPrompt } from '@/components/pwa/pwa-install-prompt';
import { Avatar } from '@/components/ui/avatar';
import { APP_CONFIG } from '@/constants/app';
import { CURRENCIES, SUPPORTED_CURRENCY_CODES } from '@/constants/currencies';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';
import { useCurrentUserQuery, useLogoutMutation } from '@/modules/auth/hooks';
import { NotificationBell } from '@/modules/notifications/components';
import { useCurrency } from '@/providers/currency-provider';
import { useTheme } from '@/providers/theme-provider';

export interface TopBarProps {
  onOpenCommandPalette: () => void;
  onOpenShortcuts: () => void;
  onOpenFeedback: () => void;
  onOpenWhatsNew: () => void;
}

export function TopBar({
  onOpenCommandPalette,
  onOpenShortcuts,
  onOpenFeedback,
  onOpenWhatsNew,
}: TopBarProps) {
  const router = useRouter();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { currency, setCurrency } = useCurrency();
  const { data: currentUser } = useCurrentUserQuery();
  const logoutMutation = useLogoutMutation();

  const [userOpen, setUserOpen] = useState(false);

  const userRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (userRef.current && !userRef.current.contains(target)) setUserOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b border-line bg-canvas/80 px-3 backdrop-blur-xl sm:gap-4 sm:px-4 md:h-16 md:px-8">
      {/* Left: Mobile Brand + Command Palette Trigger */}
      <div className="flex max-w-md min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
        <Link
          href={ROUTES.DASHBOARD}
          className="shrink-0 rounded-lg px-1 text-base font-semibold tracking-tight whitespace-nowrap text-fg focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none md:hidden"
        >
          {APP_CONFIG.NAME}
        </Link>

        <button
          type="button"
          data-tour="command-palette"
          onClick={onOpenCommandPalette}
          aria-label="Open command palette (Ctrl+K)"
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-surface text-sm text-fg-muted transition-colors hover:border-line-strong hover:text-fg focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none sm:h-10 sm:min-h-[40px] sm:w-full sm:max-w-xs sm:justify-between sm:px-3"
        >
          <span className="inline-flex min-w-0 items-center gap-2">
            <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden truncate sm:inline">Search pages &amp; actions...</span>
          </span>
          <kbd className="hidden shrink-0 items-center rounded border border-line px-1.5 py-0.5 text-[10px] font-medium text-fg-muted sm:inline-flex">
            Ctrl K
          </kbd>
        </button>
      </div>

      {/* Right: Actions */}
      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        <div className="md:hidden">
          <PWAInstallPrompt compact />
        </div>

        <button
          type="button"
          onClick={onOpenShortcuts}
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
          className="hidden h-10 min-h-[40px] w-10 min-w-[40px] cursor-pointer items-center justify-center rounded-xl text-fg-secondary transition-colors hover:bg-surface-subtle hover:text-fg focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none lg:flex"
        >
          <Keyboard className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="flex h-11 min-h-[44px] w-11 min-w-[44px] cursor-pointer items-center justify-center rounded-xl text-fg-secondary transition-colors hover:bg-surface-subtle hover:text-fg focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none md:h-10 md:min-h-[40px] md:w-10 md:min-w-[40px]"
        >
          {resolvedTheme === 'dark' ? (
            <Sun className="h-[18px] w-[18px]" aria-hidden="true" />
          ) : (
            <Moon className="h-[18px] w-[18px]" aria-hidden="true" />
          )}
        </button>

        {/* Unified Real-Time Notifications Bell */}
        <NotificationBell onOpenChange={(isOpen) => isOpen && setUserOpen(false)} />

        {/* User Menu */}
        <div ref={userRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setUserOpen((prev) => !prev);
            }}
            aria-label="Account menu"
            aria-expanded={userOpen}
            className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl p-1 pr-1.5 transition-colors hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none md:min-h-[40px] md:pr-2"
          >
            <Avatar
              name={currentUser?.name ?? 'FinFlow Member'}
              src={currentUser?.avatar ?? undefined}
              size="sm"
            />
            <span className="hidden text-left lg:block">
              <span className="block max-w-[120px] truncate text-xs leading-tight font-medium text-fg">
                {currentUser?.name ?? 'Workspace'}
              </span>
              <span className="block text-[11px] leading-tight text-fg-muted">{currency}</span>
            </span>
          </button>

          {userOpen ? (
            <div className="glass-elevated absolute right-0 z-50 mt-2 w-64 max-w-[calc(100vw-1.5rem)] space-y-2 rounded-2xl p-2 shadow-float">
              <div className="border-b border-line px-2.5 py-2">
                <p className="truncate text-sm font-semibold text-fg">
                  {currentUser?.name ?? 'Personal Workspace'}
                </p>
                <p className="truncate text-xs text-fg-muted">
                  {currentUser?.email ?? 'Display currency'}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-1 px-1">
                {SUPPORTED_CURRENCY_CODES.slice(0, 6).map((code) => {
                  const active = code === currency;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setCurrency(code)}
                      className={cn(
                        'flex h-9 cursor-pointer items-center justify-center gap-1 rounded-lg text-xs font-medium transition-colors',
                        active
                          ? 'bg-accent-soft text-accent'
                          : 'text-fg-secondary hover:bg-surface-subtle',
                      )}
                    >
                      {CURRENCIES[code].symbol} {code}
                      {active ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-0.5 border-t border-line pt-1">
                <Link
                  href={ROUTES.HELP}
                  onClick={() => setUserOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-xs font-medium text-fg-secondary transition-colors hover:bg-surface-subtle hover:text-fg"
                >
                  <LifeBuoy className="h-4 w-4" aria-hidden="true" />
                  Help Center
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setUserOpen(false);
                    onOpenFeedback();
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-xs font-medium text-fg-secondary transition-colors hover:bg-surface-subtle hover:text-fg"
                >
                  <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
                  Send Feedback
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUserOpen(false);
                    onOpenWhatsNew();
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-xs font-medium text-fg-secondary transition-colors hover:bg-surface-subtle hover:text-fg"
                >
                  <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />
                  What&apos;s New (v{APP_CONFIG.VERSION})
                </button>
                {currentUser?.role === 'admin' ? (
                  <Link
                    href={ROUTES.ADMIN}
                    onClick={() => setUserOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-xs font-medium text-accent transition-colors hover:bg-accent-soft"
                  >
                    <Shield className="h-4 w-4" aria-hidden="true" />
                    Admin Panel
                  </Link>
                ) : null}
                <Link
                  href={ROUTES.SETTINGS}
                  onClick={() => setUserOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-xs font-medium text-fg-secondary transition-colors hover:bg-surface-subtle hover:text-fg"
                >
                  <Settings className="h-4 w-4" aria-hidden="true" />
                  Security &amp; Settings
                </Link>
                <button
                  type="button"
                  disabled={logoutMutation.isPending}
                  onClick={async () => {
                    setUserOpen(false);
                    await logoutMutation.mutateAsync();
                    router.replace(ROUTES.LOGIN);
                    router.refresh();
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-xs font-medium text-loss transition-colors hover:bg-loss/10 disabled:opacity-50"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  {logoutMutation.isPending ? 'Signing out...' : 'Sign Out'}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
