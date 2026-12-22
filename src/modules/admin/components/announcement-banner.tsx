'use client';

import { AlertTriangle, CheckCircle2, Info, Megaphone, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { AnnouncementSeverity } from '@/constants/admin';
import { cn } from '@/lib/utils';
import { useActiveAnnouncementsQuery } from '@/modules/admin/hooks';

const DISMISSED_STORAGE_KEY = 'finflow_dismissed_announcements_v1';

function readDismissedIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DISMISSED_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function severityStyles(severity: AnnouncementSeverity): string {
  switch (severity) {
    case 'maintenance':
      return 'bg-loss/12 border-loss/30 text-fg';
    case 'warning':
      return 'bg-amber-500/12 border-amber-500/30 text-fg';
    case 'success':
      return 'bg-gain/12 border-gain/30 text-fg';
    default:
      return 'bg-accent-soft border-accent/30 text-fg';
  }
}

function SeverityIcon({ severity }: { severity: AnnouncementSeverity }) {
  if (severity === 'maintenance' || severity === 'warning') {
    return <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />;
  }
  if (severity === 'success') {
    return <CheckCircle2 className="h-4 w-4 shrink-0 text-gain" aria-hidden="true" />;
  }
  return <Info className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />;
}

/**
 * Displays active admin announcements and maintenance notices inside the authenticated workspace.
 */
export function AnnouncementBanner() {
  const { data } = useActiveAnnouncementsQuery();
  const [dismissedIds, setDismissedIds] = useState<string[]>(() => readDismissedIds());

  if (!data) return null;

  const visibleAnnouncements = data.announcements.filter(
    (item) => !item.dismissible || !dismissedIds.includes(item.id),
  );

  if (!data.maintenanceMode && visibleAnnouncements.length === 0) {
    return null;
  }

  const dismiss = (id: string) => {
    setDismissedIds((prev) => {
      const next = prev.includes(id) ? prev : [...prev, id];
      try {
        window.localStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-2 px-3.5 pt-4 sm:px-6 lg:px-8">
      {data.maintenanceMode ? (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-amber-500/35 bg-amber-500/12 px-4 py-2.5 text-xs text-fg sm:text-sm"
        >
          <Megaphone className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <p className="min-w-0 flex-1">
            <span className="font-semibold">Scheduled Maintenance: </span>
            {data.maintenanceMessage}
          </p>
        </div>
      ) : null}

      {visibleAnnouncements.map((item) => {
        const isInternal = Boolean(item.ctaUrl && item.ctaUrl.startsWith('/'));
        return (
          <div
            key={item.id}
            role="status"
            className={cn(
              'flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs sm:text-sm',
              severityStyles(item.severity),
            )}
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <SeverityIcon severity={item.severity} />
              <p className="min-w-0 leading-snug">
                <span className="font-semibold">{item.title}: </span>
                <span className="text-fg-secondary">{item.message}</span>
                {item.ctaLabel && item.ctaUrl ? (
                  isInternal ? (
                    <Link
                      href={item.ctaUrl}
                      className="ml-2 font-semibold whitespace-nowrap text-accent hover:underline"
                    >
                      {item.ctaLabel}
                    </Link>
                  ) : (
                    <a
                      href={item.ctaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-2 font-semibold whitespace-nowrap text-accent hover:underline"
                    >
                      {item.ctaLabel}
                    </a>
                  )
                ) : null}
              </p>
            </div>

            {item.dismissible ? (
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label={`Dismiss ${item.title}`}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-fg-muted hover:bg-surface-subtle hover:text-fg"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
