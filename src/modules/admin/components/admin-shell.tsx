'use client';

import {
  Activity,
  ArrowLeft,
  Clock,
  Cpu,
  Flag,
  Inbox,
  LayoutDashboard,
  Mail,
  Megaphone,
  Menu,
  Shield,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';

interface AdminNavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
}

const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  { label: 'Overview', href: ROUTES.ADMIN, icon: LayoutDashboard, exact: true },
  { label: 'Users', href: ROUTES.ADMIN_USERS, icon: Users },
  { label: 'AI Usage', href: ROUTES.ADMIN_AI, icon: Cpu },
  { label: 'Jobs & Crons', href: ROUTES.ADMIN_JOBS, icon: Clock },
  { label: 'Email Logs', href: ROUTES.ADMIN_EMAILS, icon: Mail },
  { label: 'Inbox', href: ROUTES.ADMIN_INBOX, icon: Inbox },
  { label: 'Feature Flags', href: ROUTES.ADMIN_FLAGS, icon: Flag },
  { label: 'System Health', href: ROUTES.ADMIN_HEALTH, icon: Activity },
  { label: 'Announcements', href: ROUTES.ADMIN_ANNOUNCEMENTS, icon: Megaphone },
];

export interface AdminShellProps {
  adminEmail: string;
  adminName: string;
  children: ReactNode;
}

export function AdminShell({ adminEmail, adminName, children }: AdminShellProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isActive = (item: AdminNavItem) =>
    item.exact ? pathname === item.href : pathname.startsWith(item.href);

  const navLinks = (
    <nav aria-label="Admin sections" className="space-y-1">
      {ADMIN_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = isActive(item);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileMenuOpen(false)}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex items-center gap-3 rounded-xl px-3 min-h-[44px] md:min-h-[40px] text-sm font-medium transition-colors',
              active
                ? 'bg-accent-soft text-accent'
                : 'text-fg-secondary hover:text-fg hover:bg-surface-subtle',
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-dvh flex bg-canvas text-fg">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-line bg-surface/80 backdrop-blur-xl sticky top-0 h-dvh">
        <div className="h-16 px-5 border-b border-line flex items-center gap-2.5">
          <span className="h-9 w-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
            <Shield className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-fg leading-tight truncate">FinFlow Admin</p>
            <p className="text-[11px] text-fg-muted leading-tight truncate">Owner Console</p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3">{navLinks}</div>

        <div className="p-3 border-t border-line space-y-2">
          <div className="px-3 py-1.5">
            <p className="text-xs font-medium text-fg truncate">{adminName}</p>
            <p className="text-[11px] text-fg-muted truncate">{adminEmail}</p>
          </div>
          <Link
            href={ROUTES.DASHBOARD}
            className="flex items-center gap-2.5 rounded-xl px-3 min-h-[40px] text-xs font-medium text-fg-secondary hover:text-fg hover:bg-surface-subtle transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Workspace
          </Link>
        </div>
      </aside>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          />
          <aside className="relative z-10 w-72 max-w-[82vw] h-full bg-surface border-r border-line flex flex-col">
            <div className="h-16 px-4 border-b border-line flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="h-9 w-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center">
                  <Shield className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="text-sm font-semibold text-fg">FinFlow Admin</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close admin menu"
                className="h-11 w-11 rounded-xl flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3">{navLinks}</div>
            <div className="p-3 border-t border-line">
              <Link
                href={ROUTES.DASHBOARD}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 min-h-[44px] text-sm font-medium text-fg-secondary hover:text-fg hover:bg-surface-subtle"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Workspace
              </Link>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-14 lg:h-16 border-b border-line bg-canvas/85 backdrop-blur-xl px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open admin navigation"
              className="lg:hidden h-11 w-11 rounded-xl flex items-center justify-center text-fg-secondary hover:text-fg hover:bg-surface-subtle cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="lg:hidden text-sm font-semibold text-fg truncate">FinFlow Admin</span>
            <span className="hidden lg:inline text-xs text-fg-muted truncate">
              Privacy-first telemetry · Aggregate counts only · All actions audit logged
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs shrink-0">
            <Link
              href={ROUTES.DASHBOARD}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-line bg-surface text-fg-secondary hover:text-fg hover:border-line-strong transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Workspace</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>
      </div>
    </div>
  );
}
