'use client';

import { ArrowRight, Check, ShieldCheck, TrendingUp } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { AppImage } from '@/components/ui/app-image';
import { buttonVariants } from '@/components/ui/button';
import { HERO_CONTENT } from '@/content/landing';
import { SMOOTH_EASE, stagger, staggerItem } from '@/lib/motion';
import { cn } from '@/lib/utils';

export function Hero() {
  const reduced = useReducedMotion();
  const { mockDashboard } = HERO_CONTENT;

  return (
    <section className="relative overflow-hidden pt-12 pb-16 sm:pt-16 sm:pb-20 lg:pt-24 lg:pb-28">
      {/* Subtle architectural ambient backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-24 h-[520px] opacity-60 dark:opacity-100"
        style={{
          background:
            'radial-gradient(ellipse 65% 55% at 22% 18%, rgba(56, 189, 248, 0.14), transparent 65%), radial-gradient(ellipse 50% 45% at 82% 24%, rgba(52, 211, 153, 0.1), transparent 60%)',
        }}
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
          {/* Left Column: Value Proposition */}
          <motion.div
            variants={stagger}
            initial={reduced ? 'visible' : 'hidden'}
            animate="visible"
            className="space-y-6 lg:col-span-6"
          >
            <motion.p
              variants={staggerItem}
              className="text-xs font-medium tracking-wide text-accent sm:text-sm"
            >
              {HERO_CONTENT.kicker}
            </motion.p>

            <motion.h1
              variants={staggerItem}
              className="text-4xl leading-[1.08] font-semibold tracking-tight [text-wrap:balance] text-fg sm:text-5xl lg:text-[3.5rem]"
            >
              {HERO_CONTENT.headline}
            </motion.h1>

            <motion.p
              variants={staggerItem}
              className="max-w-xl text-base leading-relaxed text-fg-secondary sm:text-lg"
            >
              {HERO_CONTENT.subheadline}
            </motion.p>

            <motion.div variants={staggerItem} className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href={HERO_CONTENT.primaryCta.href}
                className={cn(buttonVariants({ variant: 'primary', size: 'lg' }))}
              >
                {HERO_CONTENT.primaryCta.label}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href={HERO_CONTENT.secondaryCta.href}
                className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }))}
              >
                {HERO_CONTENT.secondaryCta.label}
              </Link>
            </motion.div>

            <motion.ul
              variants={staggerItem}
              className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 text-xs text-fg-muted sm:text-sm"
            >
              {HERO_CONTENT.trustNotes.map((note) => (
                <li key={note} className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 shrink-0 text-gain" aria-hidden="true" />
                  <span>{note}</span>
                </li>
              ))}
            </motion.ul>
          </motion.div>

          {/* Right Column: Priority Hero Visual + Floating Animated Dashboard Mock */}
          <div className="space-y-4 lg:col-span-6">
            <AppImage
              imageKey="heroDashboard"
              alt="FinFlow consolidated net worth, cash flow sparkline, and portfolio allocation preview"
              priority
              sizes="(max-width: 1024px) 100vw, 48vw"
              className="shadow-float"
            />
            <motion.div
              initial={reduced ? undefined : { opacity: 0, y: 20 }}
              animate={
                reduced
                  ? undefined
                  : {
                      opacity: 1,
                      y: [0, -6, 0],
                    }
              }
              transition={
                reduced
                  ? undefined
                  : {
                      opacity: { duration: 0.5, ease: SMOOTH_EASE },
                      y: { duration: 7, repeat: Infinity, ease: 'easeInOut' },
                    }
              }
              className="glass-elevated space-y-5 rounded-2xl p-5 sm:p-6"
            >
              {/* Mock Header */}
              <div className="flex flex-col items-start justify-between gap-3 border-b border-line pb-4 min-[380px]:flex-row sm:gap-4">
                <div className="min-w-0">
                  <p className="text-xs text-fg-muted">Consolidated Net Worth</p>
                  <p className="mt-1 text-2xl font-semibold text-fg tabular-nums sm:text-3xl">
                    {mockDashboard.netWorth}
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-gain tabular-nums">
                    <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {mockDashboard.netWorthChange} · {mockDashboard.portfolioXirr}
                  </p>
                </div>
                <div className="shrink-0 min-[380px]:text-right">
                  <p className="text-xs text-fg-muted">Savings Rate</p>
                  <p className="mt-1 text-lg font-semibold text-gain tabular-nums">
                    {mockDashboard.savingsRate}
                  </p>
                  <p className="mt-0.5 text-xs text-fg-muted">This cycle</p>
                </div>
              </div>

              {/* Monthly Income vs Expense Bar */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <p className="text-xs text-fg-muted">Monthly Income</p>
                  <p className="text-base font-semibold text-gain tabular-nums sm:text-lg">
                    {mockDashboard.monthlyIncome}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-fg-muted">Monthly Expenses</p>
                  <p className="text-base font-semibold text-loss tabular-nums sm:text-lg">
                    {mockDashboard.monthlyExpenses}
                  </p>
                </div>
              </div>

              {/* Visual Cash Flow Spark Bars */}
              <div aria-hidden="true" className="grid h-16 grid-cols-12 items-end gap-1.5 pt-2">
                {[42, 58, 49, 64, 55, 72, 68, 76, 70, 84, 79, 92].map((height, idx) => (
                  <div
                    key={idx}
                    className={cn(
                      'rounded-t-md transition-colors',
                      idx >= 9 ? 'bg-accent' : 'bg-accent/35',
                    )}
                    style={{ height: `${height}%` }}
                  />
                ))}
              </div>

              {/* Account Summary Rows */}
              <div className="space-y-2.5 border-t border-line pt-4">
                <div className="flex items-center justify-between text-xs text-fg-muted">
                  <span>Primary Ledgers</span>
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                    ACID Synced
                  </span>
                </div>
                <div className="divide-y divide-line">
                  {mockDashboard.accounts.map((acc) => (
                    <div
                      key={acc.name}
                      className="flex items-center justify-between gap-3 py-2 text-sm"
                    >
                      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                        <span className="truncate font-medium text-fg">{acc.name}</span>
                        <span className="text-xs text-fg-muted">· {acc.kind}</span>
                      </div>
                      <span className="shrink-0 font-medium text-fg tabular-nums">
                        {acc.balance}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recent Activity Footer */}
              <div className="flex items-center justify-between gap-3 border-t border-line pt-3.5 text-xs text-fg-muted">
                <span className="truncate">{mockDashboard.recentActivity[0].label}</span>
                <span className="shrink-0 font-medium text-fg tabular-nums">
                  {mockDashboard.recentActivity[0].amount}
                </span>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
