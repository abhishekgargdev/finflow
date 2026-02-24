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
    <header className="sticky top-0 z-20 h-14 md:h-16 border-b border-line bg-canvas/80 backdrop-blur-xl px-3 sm:px-4 md:px-8 flex items-center justify-between gap-2 sm:gap-4">
      {/* Left: Mobile Brand + Command Palette Trigger */}
      <div className="flex items-center gap-2.5 sm:gap-3 flex-1 min-w-0 max-w-md">
        <Link
          href={ROUTES.DASHBOARD}
          className="md:hidden text-base font-semibold tracking-tight text-fg whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg px-1"
        >
          {APP_CONFIG.NAME}
        </Link>

        <button
          type="button"
          data-tour="command-palette"
          onClick={onOpenCommandPalette}
          aria-label="Open command palette (Ctrl+K)"
          className="w-full max-w-xs min-h-[44px] md:min-h-[40px] h-11 md:h-10 rounded-xl border border-line bg-surface px-3 text-sm text-fg-muted hover:border-line-strong hover:text-fg transition-colors flex items-center justify-between gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span className="inline-flex items-center gap-2 truncate">
            <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate hidden sm:inline">Search pages &amp; actions...</span>
            <span className="truncate sm:hidden">Search...</span>
          </span>
          <kbd className="hidden sm:inline-flex items-center rounded border border-line px-1.5 py-0.5 text-[10px] font-medium text-fg-muted shrink-0">
            Ctrl K
          </kbd>
        </button>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        <div className="md:hidden">
          <PWAInstallPrompt compact />
        </div>

        <button
          type="button"
          onClick={onOpenShortcuts}
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
          className="hidden lg:flex h-10 w-10 min-h-[40px] min-w-[40px] rounded-xl items-center justify-center text-fg-secondary hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Keyboard className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="h-11 w-11 md:h-10 md:w-10 min-h-[44px] min-w-[44px] md:min-h-[40px] md:min-w-[40px] rounded-xl flex items-center justify-center text-fg-secondary hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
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
            className="flex items-center gap-2.5 rounded-xl p-1 pr-1.5 md:pr-2 min-h-[44px] md:min-h-[40px] hover:bg-surface-subtle transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Avatar
              name={currentUser?.name ?? 'FinFlow Member'}
              src={currentUser?.avatar ?? undefined}
              size="sm"
            />
            <span className="hidden lg:block text-left">
              <span className="block text-xs font-medium text-fg leading-tight truncate max-w-[120px]">
                {currentUser?.name ?? 'Workspace'}
              </span>
              <span className="block text-[11px] text-fg-muted leading-tight">{currency}</span>
            </span>
          </button>

          {userOpen ? (
            <div className="absolute right-0 mt-2 w-64 rounded-2xl glass-elevated p-2 shadow-float z-50 space-y-2">
              <div className="px-2.5 py-2 border-b border-line">
                <p className="text-sm font-semibold text-fg truncate">
                  {currentUser?.name ?? 'Personal Workspace'}
                </p>
                <p className="text-xs text-fg-muted truncate">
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
                        'h-9 rounded-lg text-xs font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer',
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

              <div className="pt-1 border-t border-line space-y-0.5">
                <Link
                  href={ROUTES.HELP}
                  onClick={() => setUserOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-xs font-medium text-fg-secondary hover:text-fg hover:bg-surface-subtle transition-colors"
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
                  className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-xs font-medium text-fg-secondary hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer"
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
                  className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-xs font-medium text-fg-secondary hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer"
                >
                  <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />
                  What&apos;s New (v{APP_CONFIG.VERSION})
                </button>
                {currentUser?.role === 'admin' ? (
                  <Link
                    href={ROUTES.ADMIN}
                    onClick={() => setUserOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-xs font-medium text-accent hover:bg-accent-soft transition-colors"
                  >
                    <Shield className="h-4 w-4" aria-hidden="true" />
                    Admin Panel
                  </Link>
                ) : null}
                <Link
                  href={ROUTES.SETTINGS}
                  onClick={() => setUserOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-xs font-medium text-fg-secondary hover:text-fg hover:bg-surface-subtle transition-colors"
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
                  className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-xs font-medium text-loss hover:bg-loss/10 transition-colors cursor-pointer disabled:opacity-50"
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
