'use client';

import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Compass,
  Database,
  Play,
  X,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';
import {
  useOnboardingQuery,
  useUpdateOnboardingMutation,
} from '@/modules/onboarding/hooks';
import { triggerProductTour } from './product-tour';

/**
 * Getting-started checklist card for the Dashboard.
 * Displays live completion progress across 6 core setup milestones and automatically hides
 * once 100% complete (or dismissed). Also surfaces a clear Demo Mode notice when sample
 * data is active so users can remove it in one click from Settings.
 */
export function GettingStartedChecklist() {
  const prefersReducedMotion = useReducedMotion();
  const onboardingQuery = useOnboardingQuery(true);
  const updateMutation = useUpdateOnboardingMutation({ silent: true });

  const data = onboardingQuery.data;
  if (!data) return null;

  const showDemoBanner = data.demo.hasDemoData;
  const checklistHidden =
    data.checklist.isComplete || Boolean(data.onboarding.checklistDismissedAt);
  const needsSetupResume = !data.onboarding.completedAt;

  if (!showDemoBanner && checklistHidden) {
    return null;
  }

  return (
    <div className="space-y-4">
      {showDemoBanner ? (
        <div className="rounded-2xl border border-accent/35 bg-accent-soft/45 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <Database className="h-4 w-4 text-accent shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
            <p className="text-xs sm:text-sm text-fg">
              <strong className="font-semibold">Demo Mode active</strong> —{' '}
              <span className="tabular-nums">{data.demo.totalRecords}</span> clearly labelled{' '}
              <span className="font-medium">[Demo]</span> records are loaded. Your real data is kept
              separate and untouched.
            </p>
          </div>
          <Link
            href={`${ROUTES.SETTINGS}?tab=data`}
            className={cn(
              buttonVariants({ variant: 'secondary', size: 'sm' }),
              'shrink-0 whitespace-nowrap',
            )}
          >
            Remove in Settings
          </Link>
        </div>
      ) : null}

      {!checklistHidden ? (
        <Card padding="lg" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs text-fg-muted">
                <span className="font-medium text-accent">Getting started</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {data.checklist.completedCount} of {data.checklist.totalCount} complete (
                  {data.checklist.percent}%)
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-semibold text-fg">
                Finish setting up your FinFlow workspace
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {needsSetupResume ? (
                <Link
                  href={ROUTES.ONBOARDING}
                  className={buttonVariants({ variant: 'primary', size: 'sm' })}
                >
                  <Play className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                  Resume Setup
                </Link>
              ) : null}

              <Button
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={<Compass className="h-3.5 w-3.5" />}
                onClick={triggerProductTour}
              >
                Product Tour
              </Button>

              <button
                type="button"
                aria-label="Dismiss getting started checklist"
                disabled={updateMutation.isPending}
                onClick={() => updateMutation.mutate({ checklistDismissed: true })}
                className="h-9 w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Progress Bar */}
          <div
            role="progressbar"
            aria-valuenow={data.checklist.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Getting started progress"
            className="h-2 w-full rounded-full bg-surface-subtle overflow-hidden"
          >
            <motion.div
              className="h-full bg-gain rounded-full"
              initial={false}
              animate={{ width: `${data.checklist.percent}%` }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.35, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>

          {/* 6 Checklist Items */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {data.checklist.items.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className={cn(
                  'group flex items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors min-h-[68px]',
                  item.completed
                    ? 'border-line bg-surface-subtle/25 text-fg-muted'
                    : 'border-line bg-surface hover:border-line-strong text-fg',
                )}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {item.completed ? (
                    <CheckCircle2
                      className="h-4 w-4 text-gain shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      className="h-4 w-4 text-fg-muted shrink-0 mt-0.5 group-hover:text-accent transition-colors"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0">
                    <p
                      className={cn(
                        'text-sm font-medium truncate',
                        item.completed ? 'line-through text-fg-muted' : 'text-fg',
                      )}
                    >
                      {item.title}
                    </p>
                    <p className="text-xs text-fg-muted mt-0.5 line-clamp-2">{item.description}</p>
                  </div>
                </div>
                {!item.completed ? (
                  <ArrowRight
                    className="h-4 w-4 text-fg-muted group-hover:text-accent shrink-0 mt-0.5 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                ) : null}
              </Link>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
