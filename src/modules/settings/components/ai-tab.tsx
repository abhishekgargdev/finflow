'use client';

import { Bot, ShieldAlert, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { FieldWrapper } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import type { AiProviderPreference } from '@/constants/settings';
import { useClearAiHistoryMutation, useUpdateSettingsMutation } from '../hooks';
import type { UserSettingsDTO } from '../schema';

interface AiTabProps {
  settings: UserSettingsDTO;
}

const PROVIDER_OPTIONS: readonly { value: AiProviderPreference; label: string }[] = [
  { value: 'auto', label: 'Auto (Gemini rotation → Grok → NVIDIA fallback)' },
  { value: 'gemini', label: 'Google Gemini (6-key pool)' },
  { value: 'grok', label: 'xAI Grok' },
  { value: 'nvidia', label: 'NVIDIA NIM' },
];

export function AiTab({ settings }: AiTabProps) {
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const updateSettings = useUpdateSettingsMutation();
  const clearAiHistory = useClearAiHistoryMutation();

  const { enabled, preferredProvider, monthlyUsed, monthlyLimit, configuredProviders } = settings.ai;
  const usagePct = monthlyLimit > 0 ? Math.min(100, Math.round((monthlyUsed / monthlyLimit) * 100)) : 0;

  return (
    <div className="space-y-6">
      <Card padding="lg" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-line pb-4">
          <div>
            <h2 className="text-base font-semibold text-fg flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />
              FinFlow AI Advisor
            </h2>
            <p className="text-xs text-fg-muted mt-0.5">
              Turn AI chat, weekly insights, and holding explanations on or off globally.
            </p>
          </div>
          <Switch
            id="settings-ai-enabled"
            checked={enabled}
            onCheckedChange={(checked) => updateSettings.mutate({ ai: { enabled: checked } })}
            label={enabled ? 'Enabled' : 'Disabled'}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
          <FieldWrapper
            label="Preferred AI Provider"
            htmlFor="settings-ai-provider"
            hint={
              configuredProviders.length > 0
                ? `Configured on server: ${configuredProviders.join(', ')}`
                : 'No provider keys configured yet — add GEMINI_API_KEYS, XAI_API_KEY, or NVIDIA_API_KEY'
            }
          >
            <Select
              id="settings-ai-provider"
              value={preferredProvider}
              disabled={!enabled}
              onChange={(e) =>
                updateSettings.mutate({
                  ai: { preferredProvider: e.target.value as AiProviderPreference },
                })
              }
              options={PROVIDER_OPTIONS}
            />
          </FieldWrapper>

          <div className="rounded-xl border border-line bg-surface-subtle/50 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-fg-muted">Monthly AI requests</span>
              <span className="font-semibold text-fg tabular-nums">
                {monthlyUsed} / {monthlyLimit}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-surface overflow-hidden border border-line">
              <div
                className="h-full rounded-full bg-accent transition-all duration-300"
                style={{ width: `${usagePct}%` }}
              />
            </div>
            <p className="text-[11px] text-fg-subtle">
              Resets automatically on the 1st of each month. Identical queries are cached in Redis.
            </p>
          </div>
        </div>
      </Card>

      <Card padding="lg" className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
            <Bot className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="space-y-2 text-xs text-fg-muted leading-relaxed">
            <h3 className="text-sm font-semibold text-fg">How FinFlow protects your financial data</h3>
            <p>
              Before any prompt reaches Gemini, Grok, or NVIDIA NIM, FinFlow strips personally
              identifiable information (emails, phone numbers, bank account numbers, PAN/card
              patterns) and sends only aggregated totals and category summaries.
            </p>
            <p>
              AI never invents market prices or balances — all figures are computed deterministically
              from your database and live market feeds. Investment commentary always carries the
              disclaimer: <span className="text-fg font-medium">Educational information, not financial advice.</span>
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-line">
          <div className="flex items-center gap-2 text-xs text-fg-muted">
            <ShieldAlert className="h-4 w-4 text-fg-subtle shrink-0" aria-hidden="true" />
            Clear all saved AI Advisor conversations and chat messages.
          </div>
          <Button
            type="button"
            variant="danger"
            size="sm"
            leftIcon={<Trash2 className="h-4 w-4" />}
            loading={clearAiHistory.isPending}
            onClick={() => setClearDialogOpen(true)}
          >
            Clear AI history
          </Button>
        </div>
      </Card>

      <ConfirmDialog
        open={clearDialogOpen}
        onClose={() => setClearDialogOpen(false)}
        onConfirm={() =>
          clearAiHistory.mutate(undefined, { onSuccess: () => setClearDialogOpen(false) })
        }
        title="Clear all AI conversation history?"
        description="All saved AI Advisor threads and messages will be soft-deleted. Your financial records and goals remain untouched."
        confirmLabel="Clear AI history"
        loading={clearAiHistory.isPending}
      />
    </div>
  );
}
