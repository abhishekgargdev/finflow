import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { Illustration, IllustrationFrame } from '@/components/illustrations';
import type { ModuleFeatureCardItem } from '@/content/landing';
import { cn } from '@/lib/utils';

export interface FeatureCardProps {
  item: ModuleFeatureCardItem;
  className?: string;
}

export function FeatureCard({ item, className }: FeatureCardProps) {
  return (
    <article
      className={cn(
        'group rounded-2xl border border-line bg-surface/80 p-6 flex flex-col justify-between gap-5 transition-colors hover:border-line-strong',
        item.spanWide && 'md:col-span-2',
        className,
      )}
    >
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <IllustrationFrame size="sm" floating={false}>
            <Illustration
              name={item.illustration}
              decorative
              animated={false}
              className="h-12 w-12"
            />
          </IllustrationFrame>
          <span className="text-xs font-medium text-fg-muted tabular-nums">
            {item.index}.
          </span>
        </div>

        <div className="space-y-2">
          <h3 className="text-lg font-semibold tracking-tight text-fg">
            {item.title}
          </h3>
          <p className="text-sm text-fg-secondary leading-relaxed">{item.summary}</p>
        </div>
      </div>

      <div className="pt-4 border-t border-line flex items-center justify-between gap-3 text-xs">
        <span className="text-fg-muted truncate">{item.highlight}</span>
        <Link
          href={`${item.href}#${item.id}`}
          className="inline-flex items-center gap-1 font-medium text-accent hover:underline shrink-0"
        >
          Details
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
