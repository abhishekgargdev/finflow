import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface SectionHeaderProps {
  kicker?: string;
  title: string;
  description?: string;
  align?: 'left' | 'center';
  action?: ReactNode;
  className?: string;
  as?: 'h1' | 'h2';
}

export function SectionHeader({
  kicker,
  title,
  description,
  align = 'left',
  action,
  className,
  as = 'h2',
}: SectionHeaderProps) {
  const Heading = as;
  const isCentered = align === 'center';

  return (
    <div
      className={cn(
        'flex flex-col gap-4',
        isCentered ? 'items-center text-center max-w-3xl mx-auto' : 'md:flex-row md:items-end md:justify-between',
        className,
      )}
    >
      <div className={cn('space-y-3', isCentered ? 'max-w-3xl' : 'max-w-2xl')}>
        {kicker ? (
          <p className="text-xs font-medium tracking-wide text-accent">{kicker}</p>
        ) : null}
        <Heading
          className={cn(
            'font-semibold tracking-tight text-fg [text-wrap:balance]',
            as === 'h1'
              ? 'text-3xl sm:text-4xl lg:text-5xl leading-[1.1]'
              : 'text-2xl sm:text-3xl lg:text-[2.15rem] leading-[1.18]',
          )}
        >
          {title}
        </Heading>
        {description ? (
          <p className="text-base text-fg-secondary leading-relaxed">{description}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
