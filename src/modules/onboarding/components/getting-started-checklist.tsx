'use client';

import { ArrowRight, CheckCircle2, Circle, Compass, Play, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';
import { useOnboardingQuery, useUpdateOnboardingMutation } from '@/modules/onboarding/hooks';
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

  const checklistHidden =
    data.checklist.isComplete || Boolean(data.onboarding.checklistDismissedAt);
  const needsSetupResume = !data.onboarding.completedAt;

  if (checklistHidden) {
    return null;
  }

  return (
    <div className="space-y-4">
      <Card padding="lg" className="space-y-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-fg-muted">
              <span className="font-medium text-accent">Getting started</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {data.checklist.completedCount} of {data.checklist.totalCount} complete (
                {data.checklist.percent}%)
              </span>
            </div>
            <h2 className="text-base font-semibold text-fg sm:text-lg">
              Finish setting up your FinFlow workspace
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {needsSetupResume ? (
              <Link
                href={ROUTES.ONBOARDING}
                className={buttonVariants({ variant: 'primary', size: 'sm' })}
              >
                <Play className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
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
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-subtle hover:text-fg"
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
          className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle"
        >
          <motion.div
            className="h-full rounded-full bg-gain"
            initial={false}
            animate={{ width: `${data.checklist.percent}%` }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.35, ease: [0.16, 1, 0.3, 1] }}
          />
        </div>

        {/* 6 Checklist Items */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {data.checklist.items.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              className={cn(
                'group flex min-h-[68px] items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors',
                item.completed
                  ? 'border-line bg-surface-subtle/25 text-fg-muted'
                  : 'border-line bg-surface text-fg hover:border-line-strong',
              )}
            >
              <div className="flex min-w-0 items-start gap-2.5">
                {item.completed ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-gain" aria-hidden="true" />
                ) : (
                  <Circle
                    className="mt-0.5 h-4 w-4 shrink-0 text-fg-muted transition-colors group-hover:text-accent"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0">
                  <p
                    className={cn(
                      'truncate text-sm font-medium',
                      item.completed ? 'text-fg-muted line-through' : 'text-fg',
                    )}
                  >
                    {item.title}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-fg-muted">{item.description}</p>
                </div>
              </div>
              {!item.completed ? (
                <ArrowRight
                  className="mt-0.5 h-4 w-4 shrink-0 text-fg-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                  aria-hidden="true"
                />
              ) : null}
            </Link>
          ))}
        </div>
      </Card>
    </div>
  );
}
