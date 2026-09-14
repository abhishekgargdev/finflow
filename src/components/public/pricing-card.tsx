'use client';

import { ArrowRight, Check } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { buttonVariants } from '@/components/ui/button';
import type { PricingComparisonRow, PricingPlan } from '@/content/pricing';
import { cn } from '@/lib/utils';

export interface PricingCardProps {
  plan: PricingPlan;
  billing: 'monthly' | 'annual';
}

export function PricingCard({ plan, billing }: PricingCardProps) {
  const priceLabel = billing === 'annual' ? plan.annualPriceLabel : plan.monthlyPriceLabel;

  return (
    <article
      className={cn(
        'rounded-2xl border p-6 sm:p-8 flex flex-col justify-between gap-8',
        plan.highlighted
          ? 'border-accent/50 bg-surface shadow-glow'
          : 'border-line bg-surface/80',
      )}
    >
      <div className="space-y-6">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-xl font-semibold text-fg">{plan.name}</h3>
            {plan.highlighted ? (
              <span className="text-xs font-medium text-accent">Most popular</span>
            ) : null}
          </div>
          <p className="text-sm text-fg-secondary leading-relaxed">{plan.tagline}</p>
        </div>

        <div className="space-y-1 pb-6 border-b border-line">
          <div className="flex items-baseline gap-1.5">
            <span className="text-4xl font-semibold tracking-tight text-fg tabular-nums">
              {priceLabel}
            </span>
            <span className="text-sm text-fg-muted">/ month</span>
          </div>
          <p className="text-xs text-fg-muted">{plan.annualSavingsNote}</p>
        </div>

        <ul className="space-y-3">
          {plan.features.map((feature) => (
            <li key={feature} className="flex items-start gap-2.5 text-sm text-fg-secondary">
              <Check className="h-4 w-4 text-gain shrink-0 mt-0.5" aria-hidden="true" />
              <span>{feature}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-3">
        <Link
          href={plan.ctaHref}
          className={cn(
            buttonVariants({
              variant: plan.highlighted ? 'primary' : 'secondary',
              size: 'lg',
            }),
            'w-full',
          )}
        >
          {plan.ctaLabel}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        <p className="text-[11px] text-fg-muted">{plan.pricingNote}</p>
      </div>
    </article>
  );
}

export interface PricingShowcaseProps {
  plans: readonly PricingPlan[];
  comparison: readonly PricingComparisonRow[];
}

export function PricingShowcase({ plans, comparison }: PricingShowcaseProps) {
  const [billing, setBilling] = useState<'monthly' | 'annual'>('annual');

  return (
    <div className="space-y-14">
      <div className="flex justify-center">
        <div
          role="group"
          aria-label="Billing interval"
          className="inline-flex items-center gap-1 p-1 rounded-xl border border-line bg-surface"
        >
          <button
            type="button"
            onClick={() => setBilling('monthly')}
            className={cn(
              'px-4 h-10 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap',
              billing === 'monthly'
                ? 'bg-accent text-accent-fg'
                : 'text-fg-secondary hover:text-fg',
            )}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setBilling('annual')}
            className={cn(
              'px-4 h-10 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap',
              billing === 'annual'
                ? 'bg-accent text-accent-fg'
                : 'text-fg-secondary hover:text-fg',
            )}
          >
            Annual (Save 17%)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 max-w-5xl mx-auto">
        {plans.map((plan) => (
          <PricingCard key={plan.id} plan={plan} billing={billing} />
        ))}
      </div>

      <div className="max-w-5xl mx-auto rounded-2xl border border-line bg-surface/80 overflow-hidden">
        <div className="px-6 py-4 border-b border-line">
          <h3 className="text-base font-semibold text-fg">Detailed capability comparison</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs text-fg-muted">
                <th className="py-3.5 px-6 font-medium">Capability</th>
                <th className="py-3.5 px-6 font-medium">Free</th>
                <th className="py-3.5 px-6 font-medium text-accent">Pro</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {comparison.map((row) => (
                <tr key={row.feature}>
                  <td className="py-3.5 px-6 font-medium text-fg">{row.feature}</td>
                  <td className="py-3.5 px-6 text-fg-secondary">{row.free}</td>
                  <td className="py-3.5 px-6 text-fg font-medium">{row.pro}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
