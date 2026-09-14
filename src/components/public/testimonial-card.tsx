import type { TestimonialItem } from '@/content/landing';
import { cn } from '@/lib/utils';

export interface TestimonialCardProps {
  item: TestimonialItem;
  className?: string;
}

export function TestimonialCard({ item, className }: TestimonialCardProps) {
  return (
    <figure
      className={cn(
        'rounded-2xl border border-line bg-surface/80 p-6 flex flex-col justify-between gap-6',
        className,
      )}
    >
      <div className="space-y-4">
        <p className="text-xs font-medium text-gain">{item.outcome}</p>
        <blockquote className="text-sm sm:text-base text-fg leading-relaxed">
          &ldquo;{item.quote}&rdquo;
        </blockquote>
      </div>

      <figcaption className="pt-4 border-t border-line space-y-1">
        <p className="text-sm font-semibold text-fg">{item.name}</p>
        <p className="text-xs text-fg-muted">
          {item.role} · {item.organization}
        </p>
      </figcaption>
    </figure>
  );
}
