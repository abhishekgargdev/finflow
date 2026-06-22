'use client';

import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Info,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ADVISOR_DISCLAIMER,
  INSIGHT_CATEGORY_META,
  type InsightSeverity,
} from '@/constants/advisor';
import { stagger, staggerItem } from '@/lib/motion';
import { cn } from '@/lib/utils';
import {
  useDismissInsightMutation,
  useGenerateInsightsMutation,
  useInsightsQuery,
} from '../hooks';

const SEVERITY_BADGE: Record<InsightSeverity, 'gain' | 'info' | 'warning' | 'loss'> = {
  positive: 'gain',
  info: 'info',
  warning: 'warning',
  critical: 'loss',
};

function SeverityIcon({ severity }: { severity: InsightSeverity }) {
  if (severity === 'positive') return <CheckCircle2 className="h-4 w-4 text-gain" />;
  if (severity === 'critical') return <ShieldAlert className="h-4 w-4 text-loss" />;
  if (severity === 'warning') return <AlertTriangle className="h-4 w-4 text-warning" />;
  return <Info className="h-4 w-4 text-accent" />;
}

export function AdvisorInsightsPanel() {
  const [severityFilter, setSeverityFilter] = useState<string>('');
  const insightsQuery = useInsightsQuery({
    severity: severityFilter || undefined,
    limit: 20,
  });
  const generateMutation = useGenerateInsightsMutation();
  const dismissMutation = useDismissInsightMutation();

  const items = insightsQuery.data?.items ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { value: '', label: 'All' },
            { value: 'critical', label: 'Critical' },
            { value: 'warning', label: 'Warnings' },
            { value: 'info', label: 'Opportunities' },
            { value: 'positive', label: 'Strengths' },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => setSeverityFilter(opt.value)}
              className={cn(
                'min-h-[36px] px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer',
                severityFilter === opt.value
                  ? 'border-accent/40 bg-accent-soft/30 text-accent'
                  : 'border-line bg-surface-subtle/50 text-fg-muted hover:text-fg',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <Button
          type="button"
          loading={generateMutation.isPending}
          onClick={() => generateMutation.mutate({ useAiEnrichment: true, forceRefresh: true })}
          leftIcon={<RefreshCw className="h-4 w-4" />}
        >
          Scan My Finances Now
        </Button>
      </div>

      {insightsQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Card key={idx} variant="glass" padding="lg" className="space-y-3">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-16 w-full" />
            </Card>
          ))}
        </div>
      ) : insightsQuery.isError ? (
        <ErrorState
          message="Could not load financial insights right now."
          onRetry={() => void insightsQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          illustration="aiOrb"
          illustrationTone="accent"
          title="No active insights yet"
          description="Run an instant scan to check overspending, subscription creep, idle cash, high-interest debt, emergency fund gap, savings rate, and portfolio concentration."
          actionLabel="Scan My Finances"
          onAction={() => generateMutation.mutate({ useAiEnrichment: true, forceRefresh: true })}
        />
      ) : (
        <motion.div
          variants={stagger}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          {items.map((insight) => (
            <motion.div key={insight.id} variants={staggerItem}>
              <Card variant="glass" padding="lg" className="h-full flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <SeverityIcon severity={insight.severity} />
                      <Badge variant={SEVERITY_BADGE[insight.severity]}>
                        {INSIGHT_CATEGORY_META[insight.category]?.label ?? insight.category}
                      </Badge>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        dismissMutation.mutate({ id: insight.id, dismissed: true })
                      }
                      aria-label={`Dismiss ${insight.title}`}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-fg-muted hover:text-fg hover:bg-surface-subtle cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-fg">{insight.title}</h3>
                    <p className="text-xs text-fg-secondary leading-relaxed">{insight.summary}</p>
                  </div>

                  <div className="rounded-xl border border-line bg-surface-subtle/40 p-3 space-y-1.5 text-xs">
                    <p className="text-fg">
                      <span className="font-semibold text-accent">What: </span>
                      {insight.what}
                    </p>
                    <p className="text-fg-muted">
                      <span className="font-semibold text-fg-secondary">Why: </span>
                      {insight.why}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-line/60">
                  <span className="text-[11px] text-fg-muted">
                    {insight.source === 'ai_enriched' ? 'AI-refined' : 'Rule engine'}
                  </span>
                  <Link
                    href={insight.actionHref}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
                  >
                    <span>{insight.actionLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </Card>
            </motion.div>
          ))}
        </motion.div>
      )}

      <p className="text-[11px] text-fg-muted">
        {insightsQuery.data?.disclaimer ?? ADVISOR_DISCLAIMER}
      </p>
    </div>
  );
}
