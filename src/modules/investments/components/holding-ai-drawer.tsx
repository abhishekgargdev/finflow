'use client';

import { AlertTriangle, Eye, Lightbulb, RefreshCw, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Skeleton } from '@/components/ui/skeleton';
import { INVESTMENT_DISCLAIMER } from '@/constants/investments';
import {
  NEWS_SENTIMENT_META,
  type HoldingAiAnalysisDTO,
  type HoldingDTO,
} from '@/modules/investments/schema';

interface HoldingAiDrawerProps {
  open: boolean;
  onClose: () => void;
  holding: HoldingDTO | null;
  analysis: HoldingAiAnalysisDTO | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function HoldingAiDrawer({
  open,
  onClose,
  holding,
  analysis,
  loading,
  error,
  onRetry,
}: HoldingAiDrawerProps) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={holding ? `Explain Move · ${holding.symbol}` : 'Explain This Move'}
      description={
        holding
          ? `${holding.name} · Grounded in live market metrics and recent headlines`
          : undefined
      }
    >
      <div className="space-y-5">
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-28 w-full rounded-xl" />
          </div>
        ) : error ? (
          <div className="space-y-3 rounded-xl border border-loss/30 bg-loss-soft/20 p-4">
            <div className="flex items-start gap-2 text-sm text-loss">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <Button size="sm" variant="secondary" onClick={onRetry}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry Analysis</span>
            </Button>
          </div>
        ) : analysis ? (
          <>
            <div className="bg-surface-muted/40 space-y-1.5 rounded-xl border border-line p-4">
              <p className="text-sm leading-relaxed text-fg">{analysis.summary}</p>
              <p className="text-[11px] text-fg-muted">
                Source model: {analysis.provider} · {analysis.model}
              </p>
            </div>

            <section className="space-y-2">
              <h4 className="flex items-center gap-2 text-xs font-semibold text-fg">
                <Lightbulb className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                <span>Key Drivers & Reasons</span>
              </h4>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-fg-muted">
                {analysis.reasons.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            </section>

            <section className="space-y-2">
              <h4 className="flex items-center gap-2 text-xs font-semibold text-fg">
                <ShieldAlert className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
                <span>Risks to Consider</span>
              </h4>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-fg-muted">
                {analysis.risks.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            </section>

            <section className="space-y-2">
              <h4 className="flex items-center gap-2 text-xs font-semibold text-fg">
                <Eye className="h-3.5 w-3.5 text-gain" aria-hidden="true" />
                <span>What to Watch Next</span>
              </h4>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-fg-muted">
                {analysis.whatToWatch.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            </section>

            {analysis.headlinesUsed.length > 0 ? (
              <section className="space-y-2 border-t border-line pt-3">
                <h4 className="text-xs font-semibold text-fg">Headlines Referenced</h4>
                <div className="space-y-2">
                  {analysis.headlinesUsed.map((h, i) => (
                    <div key={i} className="text-xs text-fg-muted">
                      <p className="text-fg">{h.title}</p>
                      <p className="text-[11px] text-fg-muted">
                        {h.source} ·{' '}
                        <span className={NEWS_SENTIMENT_META[h.sentiment].textClass}>
                          {NEWS_SENTIMENT_META[h.sentiment].label}
                        </span>
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
          </>
        ) : null}

        <div className="rounded-xl border border-warning/30 bg-warning-soft/15 px-3.5 py-2.5 text-xs text-warning">
          {analysis?.disclaimer ?? INVESTMENT_DISCLAIMER}
        </div>
      </div>
    </Drawer>
  );
}
