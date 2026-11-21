'use client';

import { ArrowUpRight, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useEffect } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { APP_CONFIG } from '@/constants/app';
import { ROUTES } from '@/constants/routes';
import { SUPPORT_STORAGE_KEYS } from '@/constants/support';
import { shouldOpenWhatsNew } from '../calculations';
import { useWhatsNewQuery } from '../hooks';

export interface WhatsNewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function WhatsNewModal({ open, onOpenChange }: WhatsNewModalProps) {
  const { data, isLoading } = useWhatsNewQuery({ enabled: open });

  // Auto-open once per version after initial mount
  useEffect(() => {
    try {
      const seenVersion = window.localStorage.getItem(SUPPORT_STORAGE_KEYS.WHATS_NEW_SEEN_VERSION);
      if (shouldOpenWhatsNew(APP_CONFIG.VERSION, seenVersion)) {
        const timer = window.setTimeout(() => {
          onOpenChange(true);
        }, 900);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // localStorage unavailable in restricted contexts
    }
    return undefined;
  }, [onOpenChange]);

  const handleDismiss = () => {
    try {
      window.localStorage.setItem(SUPPORT_STORAGE_KEYS.WHATS_NEW_SEEN_VERSION, APP_CONFIG.VERSION);
    } catch {
      // Ignore storage write errors
    }
    onOpenChange(false);
  };

  const releases = data?.releases ?? [];
  const latestRelease = releases[0];
  const earlierReleases = releases.slice(1, 3);

  return (
    <Modal
      open={open}
      onClose={handleDismiss}
      title={`What's New in FinFlow v${data?.currentVersion ?? APP_CONFIG.VERSION}`}
      description="Recent platform releases sourced directly from the FinFlow changelog."
      size="lg"
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <Link
            href={ROUTES.CHANGELOG}
            onClick={handleDismiss}
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            Full Changelog
            <ArrowUpRight className="h-3.5 w-3.5 ml-1" aria-hidden="true" />
          </Link>
          <Button type="button" size="sm" onClick={handleDismiss}>
            Got it
          </Button>
        </div>
      }
    >
      {isLoading ? (
        <div className="space-y-3 py-2">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      ) : latestRelease ? (
        <div className="space-y-5">
          {/* Current release */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-xs text-fg-muted tabular-nums">
              <Sparkles className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
              <span className="font-semibold text-fg">v{latestRelease.version}</span>
              <span aria-hidden="true">·</span>
              <span>Released {latestRelease.date}</span>
            </div>

            <ul className="divide-y divide-line rounded-xl border border-line bg-surface-subtle/40">
              {latestRelease.highlights.slice(0, 5).map((item, idx) => (
                <li key={`${latestRelease.version}-${idx}`} className="px-4 py-3 space-y-1">
                  <p className="text-sm font-medium text-fg">{item.title}</p>
                  <p className="text-xs text-fg-muted leading-relaxed">{item.description}</p>
                </li>
              ))}
            </ul>
          </section>

          {/* Previous releases */}
          {earlierReleases.length > 0 ? (
            <section className="space-y-2.5 pt-2 border-t border-line">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                Earlier releases
              </h3>
              <div className="space-y-2">
                {earlierReleases.map((release) => (
                  <div
                    key={release.version}
                    className="flex items-baseline justify-between gap-4 text-xs py-1.5"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-fg tabular-nums">v{release.version}</span>
                      <span className="text-fg-muted mx-1.5">·</span>
                      <span className="text-fg-secondary">
                        {release.highlights[0]?.title ?? 'Platform improvements'}
                      </span>
                    </div>
                    <span className="text-fg-muted tabular-nums shrink-0">{release.date}</span>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-fg-muted py-4">
          Visit the{' '}
          <Link href={ROUTES.CHANGELOG} onClick={handleDismiss} className="text-accent hover:underline">
            Changelog
          </Link>{' '}
          for the complete release history.
        </p>
      )}
    </Modal>
  );
}
