'use client';

import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Info,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';
import { useInsightsQuery } from '@/modules/advisor/hooks';
import type { DashboardAiInsightsDTO } from '@/modules/dashboard/schema';

export interface AiInsightWidgetProps {
  data: DashboardAiInsightsDTO;
  onAskAi: (prefillQuestion?: string) => void;
}

export function AiInsightWidget({ data, onAskAi }: AiInsightWidgetProps) {
  const persistedQuery = useInsightsQuery({ limit: 3 });
  const persistedItems = persistedQuery.data?.items ?? [];

  return (
    <div className="space-y-4">
      <ul className="space-y-2.5">
        {persistedItems.length > 0
          ? persistedItems.slice(0, 3).map((item) => {
              const Icon =
                item.severity === 'positive'
                  ? CheckCircle2
                  : item.severity === 'critical'
                    ? ShieldAlert
                    : item.severity === 'warning'
                      ? AlertTriangle
                      : Info;

              return (
                <li
                  key={item.id}
                  className="rounded-xl border border-line bg-surface-subtle/40 px-3.5 py-2.5 flex items-start justify-between gap-2.5"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0 mt-0.5',
                        item.severity === 'positive'
                          ? 'text-gain'
                          : item.severity === 'critical'
                            ? 'text-loss'
                            : item.severity === 'warning'
                              ? 'text-warning'
                              : 'text-accent',
                      )}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-semibold text-fg">{item.title}</p>
                      <p className="text-xs text-fg-muted leading-relaxed">{item.summary}</p>
                    </div>
                  </div>
                  <Link
                    href={item.actionHref}
                    className="text-[11px] font-medium text-accent hover:underline shrink-0 mt-0.5"
                  >
                    {item.actionLabel}
                  </Link>
                </li>
              );
            })
          : data.insights.map((item) => {
              const Icon =
                item.tone === 'positive'
                  ? CheckCircle2
                  : item.tone === 'warning'
                    ? AlertTriangle
                    : Info;

              return (
                <li
                  key={item.id}
                  className="rounded-xl border border-line bg-surface-subtle/40 px-3.5 py-2.5 flex items-start gap-2.5"
                >
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0 mt-0.5',
                      item.tone === 'positive'
                        ? 'text-gain'
                        : item.tone === 'warning'
                          ? 'text-warning'
                          : 'text-accent',
                    )}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-semibold text-fg">{item.title}</p>
                    <p className="text-xs text-fg-muted leading-relaxed">{item.detail}</p>
                  </div>
                </li>
              );
            })}
      </ul>

      <div className="rounded-xl border border-accent/30 bg-accent-soft/30 p-3.5 space-y-3">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-fg">
            Recommended next step: {data.recommendedAction.title}
          </p>
          <p className="text-xs text-fg-secondary">{data.recommendedAction.description}</p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <Link
              href={data.recommendedAction.href}
              className="text-xs font-medium text-accent hover:underline inline-flex items-center gap-1"
            >
              {data.recommendedAction.ctaLabel}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href={`${ROUTES.AI_ADVISOR}?tab=insights`}
              className="text-xs font-medium text-fg-secondary hover:text-fg hover:underline"
            >
              All Insights
            </Link>
          </div>

          <Button
            type="button"
            size="sm"
            onClick={() => onAskAi()}
            leftIcon={<Sparkles className="h-3.5 w-3.5" />}
          >
            Ask AI
          </Button>
        </div>
      </div>

      <p className="text-[11px] text-fg-muted">{data.disclaimer}</p>
    </div>
  );
}
