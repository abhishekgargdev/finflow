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
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 space-y-3">
            <div className="flex items-start gap-2 text-sm text-rose-300">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <Button size="sm" variant="secondary" onClick={onRetry}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry Analysis</span>
            </Button>
          </div>
        ) : analysis ? (
          <>
            <div className="rounded-xl border border-line bg-surface-muted/40 p-4 space-y-1.5">
              <p className="text-sm text-fg leading-relaxed">{analysis.summary}</p>
              <p className="text-[11px] text-fg-muted">
                Source model: {analysis.provider} · {analysis.model}
              </p>
            </div>

            <section className="space-y-2">
              <h4 className="flex items-center gap-2 text-xs font-semibold text-fg">
                <Lightbulb className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                <span>Key Drivers & Reasons</span>
              </h4>
              <ul className="space-y-1.5 text-sm text-fg-muted list-disc pl-5">
                {analysis.reasons.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            </section>

            <section className="space-y-2">
              <h4 className="flex items-center gap-2 text-xs font-semibold text-fg">
                <ShieldAlert className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span>Risks to Consider</span>
              </h4>
              <ul className="space-y-1.5 text-sm text-fg-muted list-disc pl-5">
                {analysis.risks.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            </section>

            <section className="space-y-2">
              <h4 className="flex items-center gap-2 text-xs font-semibold text-fg">
                <Eye className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                <span>What to Watch Next</span>
              </h4>
              <ul className="space-y-1.5 text-sm text-fg-muted list-disc pl-5">
                {analysis.whatToWatch.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            </section>

            {analysis.headlinesUsed.length > 0 ? (
              <section className="space-y-2 pt-3 border-t border-line">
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

        <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-3.5 py-2.5 text-xs text-amber-300">
          {analysis?.disclaimer ?? INVESTMENT_DISCLAIMER}
        </div>
      </div>
    </Drawer>
  );
}
