import { Illustration, IllustrationFrame } from '@/components/illustrations';
import type { StepItem } from '@/content/landing';
import { cn } from '@/lib/utils';
import { ScrollReveal } from './scroll-reveal';

export interface StepTimelineProps {
  steps: readonly StepItem[];
  orientation?: 'horizontal' | 'vertical';
  className?: string;
}

export function StepTimeline({
  steps,
  orientation = 'horizontal',
  className,
}: StepTimelineProps) {
  if (orientation === 'vertical') {
    return (
      <ol className={cn('space-y-6', className)}>
        {steps.map((item, idx) => (
          <li key={item.step}>
            <ScrollReveal delay={idx * 0.08}>
              <div className="rounded-2xl border border-line bg-surface/80 p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                <div className="md:col-span-4 flex items-center gap-4">
                  <IllustrationFrame size="sm" floating={false}>
                    <Illustration
                      name={item.illustration}
                      decorative
                      animated={false}
                      className="h-14 w-14"
                    />
                  </IllustrationFrame>
                  <div className="space-y-1 min-w-0">
                    <p className="text-sm font-semibold text-accent tabular-nums">
                      Step {item.step}
                    </p>
                    <p className="text-xs text-fg-muted">{item.metric}</p>
                  </div>
                </div>
                <div className="md:col-span-8 space-y-2.5">
                  <h3 className="text-xl font-semibold tracking-tight text-fg">
                    {item.title}
                  </h3>
                  <p className="text-sm sm:text-base text-fg-secondary leading-relaxed">
                    {item.description}
                  </p>
                  <p className="text-xs sm:text-sm text-fg-muted leading-relaxed pt-1">
                    {item.detail}
                  </p>
                </div>
              </div>
            </ScrollReveal>
          </li>
        ))}
      </ol>
    );
  }

  return (
    <ol className={cn('grid grid-cols-1 lg:grid-cols-3 gap-6', className)}>
      {steps.map((item, idx) => (
        <li key={item.step} className="h-full">
          <ScrollReveal delay={idx * 0.08} className="h-full">
            <div className="h-full rounded-2xl border border-line bg-surface/80 p-6 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <IllustrationFrame size="sm" floating={false}>
                    <Illustration
                      name={item.illustration}
                      decorative
                      animated={false}
                      className="h-12 w-12"
                    />
                  </IllustrationFrame>
                  <div className="text-right space-y-0.5">
                    <span className="text-xs font-semibold text-accent tabular-nums block">
                      Step {item.step}
                    </span>
                    <span className="text-[11px] text-fg-muted block">{item.metric}</span>
                  </div>
                </div>
                <h3 className="text-lg font-semibold tracking-tight text-fg">
                  {item.title}
                </h3>
                <p className="text-sm text-fg-secondary leading-relaxed">
                  {item.description}
                </p>
              </div>
              <p className="text-xs text-fg-muted leading-relaxed pt-4 border-t border-line">
                {item.detail}
              </p>
            </div>
          </ScrollReveal>
        </li>
      ))}
    </ol>
  );
}
