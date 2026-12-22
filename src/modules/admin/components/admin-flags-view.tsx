'use client';

import { Flag, Save } from 'lucide-react';
import { useState } from 'react';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import {
  useAdminFeatureFlagsQuery,
  useUpdateFeatureFlagsMutation,
} from '@/modules/admin/hooks';
import type { FeatureFlagsDTO } from '@/modules/admin/schema';

interface FlagItemConfig {
  key: 'showPricingPage' | 'signupsOpen' | 'aiEnabled' | 'maintenanceMode';
  title: string;
  description: string;
  dangerWhenOn?: boolean;
}

const FLAG_ITEMS: readonly FlagItemConfig[] = [
  {
    key: 'showPricingPage',
    title: 'Public Pricing Page',
    description: 'Controls whether /pricing is accessible to visitors or redirects to /features.',
  },
  {
    key: 'signupsOpen',
    title: 'Open New Registrations',
    description: 'Allow new users to create accounts via email or Google OAuth. Admin login remains unaffected.',
  },
  {
    key: 'aiEnabled',
    title: 'Global AI Features',
    description: 'Master kill-switch for AI Advisor, receipt parsing, and insights across Gemini, Grok, and NVIDIA.',
  },
  {
    key: 'maintenanceMode',
    title: 'Maintenance Mode Banner',
    description: 'Displays a prominent maintenance notice banner across all authenticated user sessions.',
    dangerWhenOn: true,
  },
];

export function AdminFlagsView() {
  const { data, isLoading, isError, error, refetch } = useAdminFeatureFlagsQuery();
  const updateMutation = useUpdateFeatureFlagsMutation();
  const [draftMessage, setDraftMessage] = useState<string | null>(null);

  if (isError) {
    return (
      <div className="space-y-6">
        <PageHeader title="Feature Flags" description="Instant runtime controls cached in Redis." />
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load feature flags.'}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  const toggleFlag = (key: FlagItemConfig['key'], currentValue: boolean) => {
    updateMutation.mutate({ [key]: !currentValue });
  };

  const currentMessage = draftMessage ?? data?.maintenanceMessage ?? '';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Feature Flags"
        description="Toggle live platform controls with optimistic updates, Redis cache invalidation, and automatic audit logging."
      />

      {isLoading || !data ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-32 w-full rounded-2xl" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {FLAG_ITEMS.map((item) => {
              const enabled = Boolean(data[item.key as keyof FeatureFlagsDTO]);
              return (
                <Card
                  key={item.key}
                  variant="glass"
                  padding="md"
                  className="flex items-start justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <Flag className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
                      <h2 className="text-sm font-semibold text-fg">{item.title}</h2>
                    </div>
                    <p className="text-xs text-fg-muted leading-relaxed">{item.description}</p>
                    <p className="text-[11px] font-medium pt-1">
                      Status:{' '}
                      <span
                        className={
                          enabled
                            ? item.dangerWhenOn
                              ? 'text-amber-400'
                              : 'text-gain'
                            : 'text-fg-muted'
                        }
                      >
                        {enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={`Toggle ${item.title}`}
                    disabled={updateMutation.isPending}
                    onClick={() => toggleFlag(item.key, enabled)}
                    className={cn(
                      'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-50',
                      enabled
                        ? item.dangerWhenOn
                          ? 'bg-amber-500 border-amber-400'
                          : 'bg-accent border-accent'
                        : 'bg-surface-subtle border-line',
                    )}
                  >
                    <span
                      className={cn(
                        'inline-block h-5 w-5 rounded-full bg-white shadow transition-transform',
                        enabled ? 'translate-x-6' : 'translate-x-1',
                      )}
                    />
                  </button>
                </Card>
              );
            })}
          </div>

          <Card variant="glass" padding="md" className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-fg">Maintenance Banner Message</h2>
              <p className="text-xs text-fg-muted mt-0.5">
                Shown to signed-in users whenever Maintenance Mode is enabled.
              </p>
            </div>
            <Textarea
              rows={3}
              value={currentMessage}
              onChange={(e) => setDraftMessage(e.target.value)}
              disabled={updateMutation.isPending}
            />
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-fg-muted">
                {data.updatedBy
                  ? `Last updated by ${data.updatedBy} on ${new Date(data.updatedAt).toLocaleString('en-IN')}`
                  : 'Using default environment configuration'}
              </p>
              <Button
                size="sm"
                loading={updateMutation.isPending}
                disabled={currentMessage.trim().length < 5}
                onClick={async () => {
                  await updateMutation.mutateAsync({ maintenanceMessage: currentMessage.trim() });
                  setDraftMessage(null);
                }}
                leftIcon={<Save className="h-3.5 w-3.5" />}
              >
                Save Message
              </Button>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
