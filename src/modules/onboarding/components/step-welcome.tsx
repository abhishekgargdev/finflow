'use client';

import { Globe2, ShieldCheck, Wallet } from 'lucide-react';
import { FieldWrapper } from '@/components/common/form-field';
import { Illustration, IllustrationFrame } from '@/components/illustrations';
import { Select } from '@/components/ui/select';
import { CURRENCIES, SUPPORTED_CURRENCY_CODES, type CurrencyCode } from '@/constants/currencies';
import { COMMON_TIMEZONES } from '@/constants/onboarding';

interface StepWelcomeProps {
  userName: string;
  currency: CurrencyCode;
  timezone: string;
  onChangeCurrency: (value: CurrencyCode) => void;
  onChangeTimezone: (value: string) => void;
  disabled?: boolean;
}

export function StepWelcome({
  userName,
  currency,
  timezone,
  onChangeCurrency,
  onChangeTimezone,
  disabled = false,
}: StepWelcomeProps) {
  const firstName = userName.trim().split(/\s+/)[0] || 'there';

  const currencyOptions = SUPPORTED_CURRENCY_CODES.map((code) => ({
    value: code,
    label: `${CURRENCIES[code].symbol} ${code} — ${CURRENCIES[code].name}`,
  }));

  const timezoneSet = new Set<string>(COMMON_TIMEZONES);
  if (timezone && !timezoneSet.has(timezone)) {
    timezoneSet.add(timezone);
  }
  const timezoneOptions = Array.from(timezoneSet).map((tz) => ({
    value: tz,
    label: tz.replace(/_/g, ' '),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <p className="text-xs font-medium text-accent">Step 1 of 8 · Regional setup</p>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-fg text-balance">
            Welcome to FinFlow, {firstName}
          </h2>
          <p className="text-sm text-fg-muted max-w-2xl leading-relaxed">
            Let&apos;s tailor your workspace in under two minutes. You can skip any step and resume
            later without losing your progress or overwriting existing records.
          </p>
        </div>
        <IllustrationFrame size="sm" tone="accent" floating={false} className="self-start sm:self-center">
          <Illustration name="wallet" size="sm" decorative animated={false} />
        </IllustrationFrame>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
        <FieldWrapper
          label="Primary Currency"
          htmlFor="onboarding-currency"
          hint="All monetary balances are stored in exact integer minor units."
          required
        >
          <Select
            id="onboarding-currency"
            value={currency}
            disabled={disabled}
            options={currencyOptions}
            onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
          />
        </FieldWrapper>

        <FieldWrapper
          label="Display Timezone"
          htmlFor="onboarding-timezone"
          hint="Timestamps stay in UTC in the database and display in your local timezone."
          required
        >
          <Select
            id="onboarding-timezone"
            value={timezone}
            disabled={disabled}
            options={timezoneOptions}
            onChange={(e) => onChangeTimezone(e.target.value)}
          />
        </FieldWrapper>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-line">
        <div className="space-y-1">
          <p className="text-sm font-medium text-fg flex items-center gap-2">
            <Wallet className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
            Unified Ledger
          </p>
          <p className="text-xs text-fg-muted leading-relaxed">
            Accounts, budgets, investments, loans, and group splits stay synced automatically.
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-sm font-medium text-fg flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-gain shrink-0" aria-hidden="true" />
            Re-Onboarding Safe
          </p>
          <p className="text-xs text-fg-muted leading-relaxed">
            Returning to this wizard never deletes or overwrites your real financial data.
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-sm font-medium text-fg flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
            Offline Ready PWA
          </p>
          <p className="text-xs text-fg-muted leading-relaxed">
            Capture expenses anywhere and sync automatically when your connection returns.
          </p>
        </div>
      </div>
    </div>
  );
}
