'use client';

import { ArrowRight, CreditCard, FolderTree, Landmark, Plus, Tags, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { ROUTES } from '@/constants/routes';
import { SETTINGS_LIMITS } from '@/constants/settings';
import { useUpdateSettingsMutation } from '../hooks';
import type { UserSettingsDTO } from '../schema';

interface ManageListsTabProps {
  settings: UserSettingsDTO;
}

function slugifyPaymentId(label: string): string {
  const base = label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return base || `method-${Date.now().toString(36)}`;
}

export function ManageListsTab({ settings }: ManageListsTabProps) {
  const [newMethodLabel, setNewMethodLabel] = useState('');
  const updateSettings = useUpdateSettingsMutation();

  const { paymentMethods, counts } = settings.lists;

  const handleToggleMethod = (id: string, enabled: boolean) => {
    const next = paymentMethods.map((item) => (item.id === id ? { ...item, enabled } : item));
    updateSettings.mutate({ lists: { paymentMethods: next } });
  };

  const handleRemoveMethod = (id: string) => {
    const next = paymentMethods.filter((item) => item.id !== id);
    if (next.length === 0) return;
    updateSettings.mutate({ lists: { paymentMethods: next } });
  };

  const handleAddMethod = (event: FormEvent) => {
    event.preventDefault();
    const label = newMethodLabel.trim();
    if (!label || paymentMethods.length >= SETTINGS_LIMITS.MAX_PAYMENT_METHODS) return;

    const baseId = slugifyPaymentId(label);
    const id = paymentMethods.some((item) => item.id === baseId)
      ? `${baseId}-${paymentMethods.length + 1}`
      : baseId;

    const next = [...paymentMethods, { id, label, enabled: true, isDefault: false }];
    updateSettings.mutate(
      { lists: { paymentMethods: next } },
      { onSuccess: () => setNewMethodLabel('') },
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          href={ROUTES.CATEGORIES}
          className="group rounded-2xl border border-line bg-surface p-5 hover:border-line-strong transition-colors flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between">
            <FolderTree className="h-5 w-5 text-accent" aria-hidden="true" />
            <ArrowRight className="h-4 w-4 text-fg-muted group-hover:text-fg transition-colors" />
          </div>
          <div>
            <div className="text-sm font-semibold text-fg">Categories</div>
            <div className="text-xs text-fg-muted mt-0.5 tabular-nums">
              {counts.categories} custom {counts.categories === 1 ? 'category' : 'categories'} ·
              Income &amp; expense trees
            </div>
          </div>
        </Link>

        <Link
          href={ROUTES.CATEGORIES}
          className="group rounded-2xl border border-line bg-surface p-5 hover:border-line-strong transition-colors flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between">
            <Tags className="h-5 w-5 text-accent" aria-hidden="true" />
            <ArrowRight className="h-4 w-4 text-fg-muted group-hover:text-fg transition-colors" />
          </div>
          <div>
            <div className="text-sm font-semibold text-fg">Tags</div>
            <div className="text-xs text-fg-muted mt-0.5 tabular-nums">
              {counts.tags} active {counts.tags === 1 ? 'tag' : 'tags'} · Cross-module labels
            </div>
          </div>
        </Link>

        <Link
          href={ROUTES.ACCOUNTS}
          className="group rounded-2xl border border-line bg-surface p-5 hover:border-line-strong transition-colors flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between">
            <Landmark className="h-5 w-5 text-accent" aria-hidden="true" />
            <ArrowRight className="h-4 w-4 text-fg-muted group-hover:text-fg transition-colors" />
          </div>
          <div>
            <div className="text-sm font-semibold text-fg">Accounts &amp; Wallets</div>
            <div className="text-xs text-fg-muted mt-0.5 tabular-nums">
              {counts.accounts} active {counts.accounts === 1 ? 'account' : 'accounts'} · Bank,
              card &amp; UPI wallets
            </div>
          </div>
        </Link>
      </div>

      <Card padding="lg" className="space-y-5">
        <div className="border-b border-line pb-4">
          <h2 className="text-base font-semibold text-fg flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-accent" aria-hidden="true" />
            Payment Methods
          </h2>
          <p className="text-xs text-fg-muted mt-0.5">
            Toggle built-in payment rails or add custom labels (e.g. RuPay Credit UPI, Corporate Card).
          </p>
        </div>

        <div className="divide-y divide-line">
          {paymentMethods.map((method) => (
            <div key={method.id} className="py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-fg">{method.label}</div>
                <div className="text-xs text-fg-subtle">
                  {method.isDefault ? 'Built-in method' : 'Custom method'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  id={`pm-${method.id}`}
                  checked={method.enabled}
                  onCheckedChange={(checked) => handleToggleMethod(method.id, checked)}
                />
                {!method.isDefault ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Remove ${method.label}`}
                    onClick={() => handleRemoveMethod(method.id)}
                  >
                    <Trash2 className="h-4 w-4 text-loss" />
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddMethod} className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-line">
          <Input
            aria-label="New payment method label"
            value={newMethodLabel}
            onChange={(e) => setNewMethodLabel(e.target.value)}
            placeholder="Add custom payment method (e.g. Sodexo / Meal Card)"
            maxLength={40}
            disabled={
              updateSettings.isPending ||
              paymentMethods.length >= SETTINGS_LIMITS.MAX_PAYMENT_METHODS
            }
          />
          <Button
            type="submit"
            variant="secondary"
            leftIcon={<Plus className="h-4 w-4" />}
            loading={updateSettings.isPending}
            disabled={
              !newMethodLabel.trim() ||
              paymentMethods.length >= SETTINGS_LIMITS.MAX_PAYMENT_METHODS
            }
            className="shrink-0"
          >
            Add method
          </Button>
        </form>
      </Card>
    </div>
  );
}
