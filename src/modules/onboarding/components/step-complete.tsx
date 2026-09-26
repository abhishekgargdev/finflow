'use client';

import { ArrowRight, Compass } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { Illustration, IllustrationFrame } from '@/components/illustrations';
import { buttonVariants } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';

interface StepCompleteProps {
  userName: string;
  accountsCount: number;
  categoriesCount: number;
  budgetsCount: number;
  goalsCount: number;
  hasDemoData: boolean;
}

const CONFETTI_PIECES = [
  { id: 0, x: -190, y: -115, rotate: -145, delay: 0.02, colorClass: 'bg-accent' },
  { id: 1, x: -150, y: -150, rotate: 110, delay: 0.06, colorClass: 'bg-gain' },
  { id: 2, x: -110, y: -125, rotate: -90, delay: 0.04, colorClass: 'bg-warning' },
  { id: 3, x: -70, y: -165, rotate: 165, delay: 0.08, colorClass: 'bg-accent' },
  { id: 4, x: -30, y: -135, rotate: -60, delay: 0.01, colorClass: 'bg-gain' },
  { id: 5, x: 10, y: -170, rotate: 140, delay: 0.05, colorClass: 'bg-warning' },
  { id: 6, x: 55, y: -130, rotate: -120, delay: 0.03, colorClass: 'bg-accent' },
  { id: 7, x: 95, y: -160, rotate: 85, delay: 0.07, colorClass: 'bg-gain' },
  { id: 8, x: 140, y: -120, rotate: -160, delay: 0.02, colorClass: 'bg-warning' },
  { id: 9, x: 185, y: -145, rotate: 130, delay: 0.06, colorClass: 'bg-accent' },
  { id: 10, x: -165, y: -70, rotate: 95, delay: 0.1, colorClass: 'bg-gain' },
  { id: 11, x: -85, y: -95, rotate: -135, delay: 0.11, colorClass: 'bg-warning' },
  { id: 12, x: 35, y: -100, rotate: 155, delay: 0.09, colorClass: 'bg-accent' },
  { id: 13, x: 120, y: -85, rotate: -80, delay: 0.12, colorClass: 'bg-gain' },
  { id: 14, x: 170, y: -65, rotate: 115, delay: 0.1, colorClass: 'bg-warning' },
  { id: 15, x: -120, y: -45, rotate: -105, delay: 0.13, colorClass: 'bg-accent' },
] as const;

export function StepComplete({
  userName,
  accountsCount,
  categoriesCount,
  budgetsCount,
  goalsCount,
  hasDemoData,
}: StepCompleteProps) {
  const prefersReducedMotion = useReducedMotion();
  const firstName = userName.trim().split(/\s+/)[0] || 'there';

  return (
    <div className="relative py-6 sm:py-8 text-center space-y-6 overflow-hidden">
      {/* Respectful celebratory confetti burst */}
      {!prefersReducedMotion ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-24 -translate-x-1/2"
        >
          {CONFETTI_PIECES.map((piece) => (
            <motion.span
              key={piece.id}
              initial={{ opacity: 0, x: 0, y: 0, scale: 0.4, rotate: 0 }}
              animate={{
                opacity: [0, 1, 1, 0],
                x: piece.x,
                y: [0, piece.y, piece.y + 95],
                scale: [0.4, 1, 0.9],
                rotate: piece.rotate,
              }}
              transition={{
                duration: 1.5,
                delay: piece.delay,
                ease: [0.16, 1, 0.3, 1],
              }}
              className={`absolute h-2.5 w-1.5 rounded-sm ${piece.colorClass}`}
            />
          ))}
        </div>
      ) : null}

      <div className="relative z-10 flex justify-center">
        <IllustrationFrame size="sm" tone="gain">
          <Illustration name="successCheck" size="sm" decorative />
        </IllustrationFrame>
      </div>

      <div className="relative z-10 space-y-2 max-w-lg mx-auto">
        <p className="text-xs font-medium text-gain">Setup complete</p>
        <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-fg text-balance">
          You&apos;re all set, {firstName}
        </h2>
        <p className="text-sm text-fg-muted leading-relaxed">
          Your FinFlow workspace is ready. Jump straight into your financial command center or take
          a 60-second interactive tour of key shortcuts and widgets.
        </p>
      </div>

      {/* Compact numeric summary strip */}
      <div className="relative z-10 max-w-xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
        <div className="rounded-xl border border-line bg-surface-subtle/30 p-3">
          <p className="text-lg font-semibold text-fg tabular-nums">{accountsCount}</p>
          <p className="text-xs text-fg-muted">Accounts</p>
        </div>
        <div className="rounded-xl border border-line bg-surface-subtle/30 p-3">
          <p className="text-lg font-semibold text-fg tabular-nums">{categoriesCount}</p>
          <p className="text-xs text-fg-muted">Categories</p>
        </div>
        <div className="rounded-xl border border-line bg-surface-subtle/30 p-3">
          <p className="text-lg font-semibold text-fg tabular-nums">{budgetsCount}</p>
          <p className="text-xs text-fg-muted">Budgets</p>
        </div>
        <div className="rounded-xl border border-line bg-surface-subtle/30 p-3">
          <p className="text-lg font-semibold text-fg tabular-nums">{goalsCount}</p>
          <p className="text-xs text-fg-muted">Goals</p>
        </div>
      </div>

      {hasDemoData ? (
        <p className="relative z-10 text-xs text-fg-muted">
          Demo Mode sample records are active—remove them anytime in one click from{' '}
          <Link href={`${ROUTES.SETTINGS}?tab=data`} className="text-accent hover:underline">
            Settings → Data
          </Link>
          .
        </p>
      ) : null}

      <div className="relative z-10 flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
        <Link
          href={ROUTES.DASHBOARD}
          className={buttonVariants({ variant: 'primary', size: 'lg' })}
        >
          Open Dashboard
          <ArrowRight className="h-4 w-4 ml-1.5" aria-hidden="true" />
        </Link>
        <Link
          href={`${ROUTES.DASHBOARD}?tour=1`}
          className={buttonVariants({ variant: 'secondary', size: 'lg' })}
        >
          <Compass className="h-4 w-4 mr-1.5" aria-hidden="true" />
          Take Interactive Tour
        </Link>
      </div>
    </div>
  );
}
