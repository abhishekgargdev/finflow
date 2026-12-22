'use client';

import { Check, Plus, Trash2 } from 'lucide-react';
import { useRef } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { FieldWrapper } from '@/components/common/form-field';
import { Illustration, IllustrationFrame } from '@/components/illustrations';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import type { AccountType } from '@/constants/accounts';
import type { CurrencyCode } from '@/constants/currencies';
import { STARTER_ACCOUNT_TEMPLATES } from '@/constants/onboarding';
import type { OnboardingStarterAccountInput } from '@/modules/onboarding/schema';

export interface AccountDraftRow extends OnboardingStarterAccountInput {
  draftId: string;
}

interface StepAccountsProps {
  currency: CurrencyCode;
  drafts: AccountDraftRow[];
  existingAccounts: {
    id: string;
    name: string;
    type: string;
    currentBalance: number;
    currency: string;
    isDemo: boolean;
  }[];
  onChangeDrafts: (next: AccountDraftRow[]) => void;
  disabled?: boolean;
}

const TYPE_OPTIONS: { value: AccountType; label: string }[] = [
  { value: 'bank', label: 'Bank Account' },
  { value: 'cash', label: 'Cash' },
  { value: 'wallet', label: 'Digital Wallet / UPI' },
  { value: 'credit_card', label: 'Credit Card' },
];

export function StepAccounts({
  currency,
  drafts,
  existingAccounts,
  onChangeDrafts,
  disabled = false,
}: StepAccountsProps) {
  const nextIdRef = useRef(1);
  const existingNames = new Set(existingAccounts.map((a) => a.name.toLowerCase()));

  const addTemplate = (key: string) => {
    const tpl = STARTER_ACCOUNT_TEMPLATES.find((t) => t.key === key);
    if (!tpl) return;
    if (drafts.some((d) => d.name.toLowerCase() === tpl.name.toLowerCase())) return;
    const seq = nextIdRef.current++;
    onChangeDrafts([
      ...drafts,
      {
        draftId: `${tpl.key}-${seq}`,
        name: tpl.name,
        type: tpl.type,
        bankName: tpl.bankName,
        openingBalanceMinor: tpl.defaultBalanceMinor,
        creditLimitMinor: tpl.creditLimitMinor ?? null,
        icon: tpl.icon,
        color: tpl.color,
      },
    ]);
  };

  const addBlankRow = () => {
    const seq = nextIdRef.current++;
    onChangeDrafts([
      ...drafts,
      {
        draftId: `custom-${seq}`,
        name: '',
        type: 'bank',
        bankName: '',
        openingBalanceMinor: 0,
        creditLimitMinor: null,
        icon: 'landmark',
        color: 'sky',
      },
    ]);
  };

  const updateRow = (draftId: string, patch: Partial<AccountDraftRow>) => {
    onChangeDrafts(drafts.map((row) => (row.draftId === draftId ? { ...row, ...patch } : row)));
  };

  const removeRow = (draftId: string) => {
    onChangeDrafts(drafts.filter((row) => row.draftId !== draftId));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-2">
          <p className="text-xs font-medium text-accent">Step 2 of 8 · Starting balances</p>
          <h2 className="text-2xl font-semibold tracking-tight text-fg">
            Add your accounts with opening balances
          </h2>
          <p className="max-w-2xl text-sm text-fg-muted">
            Add your bank, cash, digital wallet, or credit card so net worth and cash flow stay
            exact. Existing accounts are preserved untouched.
          </p>
        </div>
        <IllustrationFrame
          size="sm"
          tone="info"
          floating={false}
          className="self-start sm:self-center"
        >
          <Illustration name="bank" size="sm" decorative animated={false} />
        </IllustrationFrame>
      </div>

      {existingAccounts.length > 0 ? (
        <div className="space-y-2.5 rounded-xl border border-line bg-surface-subtle/40 p-4">
          <p className="text-xs font-medium text-fg-secondary">
            Already in your workspace ({existingAccounts.length})
          </p>
          <div className="divide-y divide-line">
            {existingAccounts.slice(0, 5).map((acc) => (
              <div key={acc.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div className="min-w-0">
                  <span className="truncate font-medium text-fg">{acc.name}</span>
                  <span className="ml-2 text-xs text-fg-muted">
                    · {acc.type.replace('_', ' ')}
                    {acc.isDemo ? ' · Demo' : ''}
                  </span>
                </div>
                <AmountText
                  minorUnits={acc.currentBalance}
                  currency={acc.currency as CurrencyCode}
                  className="shrink-0 text-sm font-medium"
                />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Quick Starter Presets */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-fg-secondary">Quick-add starter templates</p>
        <div className="flex flex-wrap gap-2">
          {STARTER_ACCOUNT_TEMPLATES.map((tpl) => {
            const added =
              drafts.some((d) => d.name.toLowerCase() === tpl.name.toLowerCase()) ||
              existingNames.has(tpl.name.toLowerCase());
            return (
              <button
                key={tpl.key}
                type="button"
                disabled={disabled || added}
                onClick={() => addTemplate(tpl.key)}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-medium whitespace-nowrap text-fg transition-colors hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-50"
              >
                {added ? (
                  <Check className="h-3.5 w-3.5 text-gain" aria-hidden="true" />
                ) : (
                  <Plus className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                )}
                {tpl.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Editable New Account Rows */}
      <div className="space-y-4">
        {drafts.map((row, index) => (
          <div
            key={row.draftId}
            className="space-y-4 rounded-xl border border-line bg-surface-subtle/30 p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-fg-secondary">New Account {index + 1}</p>
              <button
                type="button"
                disabled={disabled}
                onClick={() => removeRow(row.draftId)}
                aria-label={`Remove account ${index + 1}`}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 px-2 text-xs text-fg-muted transition-colors hover:text-loss"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Remove
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <FieldWrapper label="Account Name" htmlFor={`acc-name-${row.draftId}`} required>
                <Input
                  id={`acc-name-${row.draftId}`}
                  value={row.name}
                  disabled={disabled}
                  placeholder="e.g. HDFC Savings"
                  onChange={(e) => updateRow(row.draftId, { name: e.target.value })}
                />
              </FieldWrapper>

              <FieldWrapper label="Type" htmlFor={`acc-type-${row.draftId}`}>
                <Select
                  id={`acc-type-${row.draftId}`}
                  value={row.type}
                  disabled={disabled}
                  options={TYPE_OPTIONS}
                  onChange={(e) => updateRow(row.draftId, { type: e.target.value as AccountType })}
                />
              </FieldWrapper>

              <FieldWrapper
                label={
                  row.type === 'credit_card'
                    ? 'Current Balance (negative if owed)'
                    : 'Opening Balance'
                }
                htmlFor={`acc-bal-${row.draftId}`}
              >
                <MoneyInput
                  id={`acc-bal-${row.draftId}`}
                  value={row.openingBalanceMinor}
                  currency={currency}
                  allowNegative={row.type === 'credit_card'}
                  disabled={disabled}
                  onChange={(minor) => updateRow(row.draftId, { openingBalanceMinor: minor ?? 0 })}
                />
              </FieldWrapper>
            </div>
          </div>
        ))}

        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={disabled || drafts.length >= 10}
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={addBlankRow}
        >
          Add another account
        </Button>
      </div>
    </div>
  );
}
