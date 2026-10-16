'use client';

import { Plus, Repeat, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useBillsInsightsQuery } from '../hooks';
import type { DetectedSubscriptionSuggestionDTO } from '../schema';

export interface SubscriptionInsightsPanelProps {
  onTrackSuggestion: (suggestion: DetectedSubscriptionSuggestionDTO) => void;
  onInspectBill: (billId: string) => void;
}

export function SubscriptionInsightsPanel({
  onTrackSuggestion,
  onInspectBill,
}: SubscriptionInsightsPanelProps) {
  const [aiEnabled, setAiEnabled] = useState(false);
  const insightsQuery = useBillsInsightsQuery(aiEnabled);

  const suggestions = insightsQuery.data?.suggestions ?? [];
  const unusedHints = insightsQuery.data?.unusedHints ?? [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Detected Recurring Merchants */}
      <Card className="p-5 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-fg flex items-center gap-1.5">
                <Repeat className="h-4 w-4 text-accent" />
                Detected recurring charges
              </h2>
              <p className="text-xs text-fg-muted mt-0.5">
                Repeated merchant expenses not yet tracked as bills or subscriptions
              </p>
            </div>
            <span className="text-xs text-fg-muted tabular-nums shrink-0">
              {suggestions.length} found
            </span>
          </div>

          {insightsQuery.isLoading ? (
            <div className="space-y-2.5">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : suggestions.length === 0 ? (
            <p className="text-xs text-fg-muted py-4">
              No untracked recurring merchant charges detected from your recent expense ledger.
            </p>
          ) : (
            <div className="divide-y divide-line border-t border-line">
              {suggestions.slice(0, 5).map((item) => (
                <div
                  key={item.normalizedMerchant}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-fg truncate">{item.merchant}</p>
                    <p className="text-xs text-fg-muted tabular-nums">
                      {item.detectedFrequency} · Day {item.suggestedDueDay} · {item.occurrencesCount}{' '}
                      charges · {item.confidence} confidence
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <AmountText
                      amountMinor={item.estimatedAmountMinor}
                      currency={item.currency}
                      kind="expense"
                      className="text-sm font-semibold"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => onTrackSuggestion(item)}
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" />
                      Track
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      {/* Unused Subscription Audit (Deterministic + AI) */}
      <Card className="p-5 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-fg flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-accent" />
                Unused &amp; creeping subscription hints
              </h2>
              <p className="text-xs text-fg-muted mt-0.5">
                Flags price hikes, skipped cycles, overlap, and auto-pay renewals to review
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={insightsQuery.isFetching && aiEnabled}
              onClick={() => setAiEnabled(true)}
              className="shrink-0 whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 mr-1.5" />
              {aiEnabled ? 'AI audited' : 'Run AI audit'}
            </Button>
          </div>

          {insightsQuery.isLoading ? (
            <div className="space-y-2.5">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : unusedHints.length === 0 ? (
            <p className="text-xs text-fg-muted py-4">
              Your active subscriptions look lean — no skipped cycles, price spikes, or unused auto-pays detected.
            </p>
          ) : (
            <div className="divide-y divide-line border-t border-line">
              {unusedHints.map((hint) => (
                <div
                  key={hint.billId}
                  className="py-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => onInspectBill(hint.billId)}
                      className="text-sm font-medium text-fg hover:text-accent transition-colors text-left"
                    >
                      {hint.name}
                    </button>
                    <p className="text-xs text-fg-muted leading-relaxed">{hint.reason}</p>
                    <p className="text-xs text-fg leading-relaxed">{hint.suggestedAction}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <AmountText
                      amountMinor={hint.yearlyMinor}
                      currency={hint.currency}
                      kind="expense"
                      className="text-xs font-semibold block"
                    />
                    <span className="text-[11px] text-fg-muted">per year</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <p className="text-[11px] text-fg-muted border-t border-line pt-2.5">
          {insightsQuery.data?.disclaimer ?? 'Educational information, not financial advice.'}
        </p>
      </Card>
    </div>
  );
}
