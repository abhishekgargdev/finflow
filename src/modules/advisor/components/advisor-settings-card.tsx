'use client';

import { ShieldCheck, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAiSettingsQuery, useUpdateAiSettingsMutation } from '../hooks';

export function AdvisorSettingsCard() {
  const settingsQuery = useAiSettingsQuery();
  const updateMutation = useUpdateAiSettingsMutation();

  if (settingsQuery.isLoading) {
    return (
      <Card variant="glass" padding="lg" className="space-y-3">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-10 w-32" />
      </Card>
    );
  }

  const settings = settingsQuery.data;
  const aiEnabled = settings?.aiEnabled ?? true;
  const used = settings?.used ?? 0;
  const limit = settings?.limit ?? 250;
  const usagePct = Math.min(100, Math.round((used / Math.max(1, limit)) * 100));

  return (
    <Card variant="glass" padding="lg" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />
            <h2 className="text-base font-semibold text-fg">AI Advisor & Privacy Controls</h2>
            <Badge variant={aiEnabled ? 'gain' : 'neutral'}>
              {aiEnabled ? 'Enabled' : 'Turned Off'}
            </Badge>
          </div>
          <p className="text-xs text-fg-muted leading-relaxed">
            PII (emails, phone numbers, UPI IDs, and account numbers) is automatically stripped before
            any aggregated summary reaches an AI model. You can disable AI features anytime.
          </p>
        </div>

        <Button
          type="button"
          variant={aiEnabled ? 'outline' : 'primary'}
          loading={updateMutation.isPending}
          onClick={() => updateMutation.mutate({ aiEnabled: !aiEnabled })}
          className="shrink-0"
        >
          {aiEnabled ? 'Turn Off AI' : 'Enable AI Advisor'}
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-line/70">
        <div className="rounded-xl border border-line bg-surface-subtle/50 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-fg-muted">Monthly AI requests ({settings?.month ?? 'Current'})</span>
            <span className="font-semibold text-fg tabular-nums">
              {used} / {limit}
            </span>
          </div>
          <div className="h-2 rounded-full bg-surface overflow-hidden">
            <div
              className="h-full rounded-full bg-accent transition-all duration-300"
              style={{ width: `${usagePct}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-line bg-surface-subtle/50 p-3 flex items-start gap-2.5">
          <ShieldCheck className="h-4 w-4 text-gain shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="text-xs font-medium text-fg">Active provider chain</p>
            <div className="flex flex-wrap gap-1.5">
              {settings?.configuredProviders && settings.configuredProviders.length > 0 ? (
                settings.configuredProviders.map((provider) => (
                  <Badge key={provider} variant="neutral" className="uppercase text-[10px]">
                    {provider}
                  </Badge>
                ))
              ) : (
                <span className="text-xs text-fg-muted">
                  Deterministic mode (add GEMINI_API_KEY in Secrets to enable LLM)
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}
