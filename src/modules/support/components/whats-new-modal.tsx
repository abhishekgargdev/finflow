'use client';

import { ArrowUpRight, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { Button, buttonVariants } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { APP_CONFIG } from '@/constants/app';
import { ROUTES } from '@/constants/routes';
import { SUPPORT_STORAGE_KEYS } from '@/constants/support';
import { useWhatsNewQuery } from '../hooks';

export interface WhatsNewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function WhatsNewModal({ open, onOpenChange }: WhatsNewModalProps) {
  const { data, isLoading } = useWhatsNewQuery({ enabled: open });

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
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <Link
            href={ROUTES.CHANGELOG}
            onClick={handleDismiss}
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            Full Changelog
            <ArrowUpRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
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
              <Sparkles className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span className="font-semibold text-fg">v{latestRelease.version}</span>
              <span aria-hidden="true">·</span>
              <span>Released {latestRelease.date}</span>
            </div>

            <ul className="divide-y divide-line rounded-xl border border-line bg-surface-subtle/40">
              {latestRelease.highlights.slice(0, 5).map((item, idx) => (
                <li key={`${latestRelease.version}-${idx}`} className="space-y-1 px-4 py-3">
                  <p className="text-sm font-medium text-fg">{item.title}</p>
                  <p className="text-xs leading-relaxed text-fg-muted">{item.description}</p>
                </li>
              ))}
            </ul>
          </section>

          {/* Previous releases */}
          {earlierReleases.length > 0 ? (
            <section className="space-y-2.5 border-t border-line pt-2">
              <h3 className="text-xs font-semibold tracking-wider text-fg-muted uppercase">
                Earlier releases
              </h3>
              <div className="space-y-2">
                {earlierReleases.map((release) => (
                  <div
                    key={release.version}
                    className="flex items-baseline justify-between gap-4 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-fg tabular-nums">v{release.version}</span>
                      <span className="mx-1.5 text-fg-muted">·</span>
                      <span className="text-fg-secondary">
                        {release.highlights[0]?.title ?? 'Platform improvements'}
                      </span>
                    </div>
                    <span className="shrink-0 text-fg-muted tabular-nums">{release.date}</span>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : (
        <p className="py-4 text-sm text-fg-muted">
          Visit the{' '}
          <Link
            href={ROUTES.CHANGELOG}
            onClick={handleDismiss}
            className="text-accent hover:underline"
          >
            Changelog
          </Link>{' '}
          for the complete release history.
        </p>
      )}
    </Modal>
  );
}
