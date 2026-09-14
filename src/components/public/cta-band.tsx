import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface CtaBandProps {
  title: string;
  description: string;
  primaryCta: { label: string; href: string };
  secondaryCta?: { label: string; href: string };
  className?: string;
}

export function CtaBand({
  title,
  description,
  primaryCta,
  secondaryCta,
  className,
}: CtaBandProps) {
  return (
    <section
      className={cn(
        'relative overflow-hidden rounded-2xl border border-line bg-surface/85 p-8 sm:p-12 lg:p-14',
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-20 h-72 w-72 rounded-full bg-accent/15 blur-3xl"
      />
      <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
        <div className="space-y-3 max-w-2xl">
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-tight text-fg [text-wrap:balance]">
            {title}
          </h2>
          <p className="text-base text-fg-secondary leading-relaxed">{description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            href={primaryCta.href}
            className={cn(buttonVariants({ variant: 'primary', size: 'lg' }))}
          >
            {primaryCta.label}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          {secondaryCta ? (
            <Link
              href={secondaryCta.href}
              className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }))}
            >
              {secondaryCta.label}
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}
