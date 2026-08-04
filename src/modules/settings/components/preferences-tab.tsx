'use client';

import { Calendar, Globe, Landmark } from 'lucide-react';
import { FieldWrapper } from '@/components/common/form-field';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { CURRENCIES, SUPPORTED_CURRENCY_CODES, type CurrencyCode } from '@/constants/currencies';
import {
  COMMON_TIMEZONES,
  DATE_FORMATS,
  FIRST_DAYS_OF_WEEK,
  SUPPORTED_LANGUAGES,
  type DateFormatStyle,
  type FirstDayOfWeek,
  type NumberFormatStyle,
  type SupportedLanguageCode,
} from '@/constants/settings';
import { useAccountsQuery } from '@/modules/accounts/hooks';
import { useUpdateSettingsMutation } from '../hooks';
import type { UserSettingsDTO } from '../schema';

interface PreferencesTabProps {
  settings: UserSettingsDTO;
}

const SAMPLE_DATE = new Date(Date.UTC(2026, 2, 18));

function previewNumber(style: NumberFormatStyle): string {
  const locale = style === 'indian' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(1234567.89);
}

function previewDate(format: DateFormatStyle): string {
  const dd = String(SAMPLE_DATE.getUTCDate()).padStart(2, '0');
  const mm = String(SAMPLE_DATE.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = String(SAMPLE_DATE.getUTCFullYear());
  switch (format) {
    case 'DD/MM/YYYY':
      return `${dd}/${mm}/${yyyy}`;
    case 'MM/DD/YYYY':
      return `${mm}/${dd}/${yyyy}`;
    case 'YYYY-MM-DD':
      return `${yyyy}-${mm}-${dd}`;
    case 'DD MMM YYYY':
      return `${dd} Mar ${yyyy}`;
  }
}

const MONTH_DAYS = Array.from({ length: 28 }, (_, index) => {
  const day = index + 1;
  const suffix =
    day === 1 || day === 21 ? 'st' : day === 2 || day === 22 ? 'nd' : day === 3 || day === 23 ? 'rd' : 'th';
  return {
    value: String(day),
    label: day === 1 ? '1st of every month (Calendar)' : `${day}${suffix} of every month (Salary cycle)`,
  };
});

export function PreferencesTab({ settings }: PreferencesTabProps) {
  const updateSettings = useUpdateSettingsMutation();
  const { data: accountsData } = useAccountsQuery({ includeArchived: false });
  const accounts = accountsData?.accounts ?? [];

  const prefs = settings.preferences;
  const currencySymbol = CURRENCIES[prefs.currency]?.symbol ?? '₹';

  const timezoneOptions = COMMON_TIMEZONES.includes(
    prefs.timezone as (typeof COMMON_TIMEZONES)[number],
  )
    ? COMMON_TIMEZONES.map((tz) => ({ value: tz, label: tz.replace(/_/g, ' ') }))
    : [
        { value: prefs.timezone, label: prefs.timezone.replace(/_/g, ' ') },
        ...COMMON_TIMEZONES.map((tz) => ({ value: tz, label: tz.replace(/_/g, ' ') })),
      ];

  const accountOptions = [
    { value: '', label: 'No default account (ask every time)' },
    ...accounts.map((acc) => ({
      value: acc.id,
      label: `${acc.name}${acc.bankName ? ` • ${acc.bankName}` : ''}`,
    })),
  ];

  const patchPreference = (next: Partial<UserSettingsDTO['preferences']>) => {
    updateSettings.mutate({ preferences: next });
  };

  return (
    <div className="space-y-6">
      <Card padding="lg" className="space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
          <div>
            <h2 className="text-base font-semibold text-fg flex items-center gap-2">
              <Globe className="h-4 w-4 text-accent" aria-hidden="true" />
              Currency & Regional Formatting
            </h2>
            <p className="text-xs text-fg-muted mt-0.5">
              Changes apply immediately across dashboards, charts, and transaction inputs.
            </p>
          </div>
          <div className="text-right hidden sm:block">
            <div className="text-[11px] uppercase tracking-wider text-fg-subtle">Live preview</div>
            <div className="text-sm font-semibold tabular-nums text-fg mt-0.5">
              {currencySymbol}
              {previewNumber(prefs.numberFormat)} · {previewDate(prefs.dateFormat)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FieldWrapper label="Primary Currency" htmlFor="pref-currency">
            <Select
              id="pref-currency"
              value={prefs.currency}
              onChange={(e) => patchPreference({ currency: e.target.value as CurrencyCode })}
              options={SUPPORTED_CURRENCY_CODES.map((code) => ({
                value: code,
                label: `${CURRENCIES[code].symbol} ${code} — ${CURRENCIES[code].name}`,
              }))}
            />
          </FieldWrapper>

          <FieldWrapper label="Number Grouping Format" htmlFor="pref-number-format">
            <Select
              id="pref-number-format"
              value={prefs.numberFormat}
              onChange={(e) =>
                patchPreference({ numberFormat: e.target.value as NumberFormatStyle })
              }
              options={[
                { value: 'indian', label: `Indian Lakh / Crore (${previewNumber('indian')})` },
                {
                  value: 'international',
                  label: `International Million (${previewNumber('international')})`,
                },
              ]}
            />
          </FieldWrapper>

          <FieldWrapper label="Date Format" htmlFor="pref-date-format">
            <Select
              id="pref-date-format"
              value={prefs.dateFormat}
              onChange={(e) => patchPreference({ dateFormat: e.target.value as DateFormatStyle })}
              options={DATE_FORMATS.map((fmt) => ({
                value: fmt,
                label: `${fmt} (${previewDate(fmt)})`,
              }))}
            />
          </FieldWrapper>

          <FieldWrapper label="Language" htmlFor="pref-language">
            <Select
              id="pref-language"
              value={prefs.language}
              onChange={(e) => patchPreference({ language: e.target.value as SupportedLanguageCode })}
              options={SUPPORTED_LANGUAGES.map((lang) => ({
                value: lang.code,
                label: lang.label,
              }))}
            />
          </FieldWrapper>
        </div>
      </Card>

      <Card padding="lg" className="space-y-5">
        <div className="border-b border-line pb-4">
          <h2 className="text-base font-semibold text-fg flex items-center gap-2">
            <Calendar className="h-4 w-4 text-accent" aria-hidden="true" />
            Calendar, Timezone & Default Account
          </h2>
          <p className="text-xs text-fg-muted mt-0.5">
            Align budget periods with your salary day and pre-select your primary transaction account.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FieldWrapper label="First Day of Week" htmlFor="pref-first-day">
            <Select
              id="pref-first-day"
              value={prefs.firstDayOfWeek}
              onChange={(e) => patchPreference({ firstDayOfWeek: e.target.value as FirstDayOfWeek })}
              options={FIRST_DAYS_OF_WEEK.map((day) => ({
                value: day,
                label: day.charAt(0).toUpperCase() + day.slice(1),
              }))}
            />
          </FieldWrapper>

          <FieldWrapper
            label="Month Start Day (Salary Day)"
            htmlFor="pref-month-start"
            hint="Used to frame monthly budget and cashflow cycles"
          >
            <Select
              id="pref-month-start"
              value={String(prefs.monthStartDay)}
              onChange={(e) => patchPreference({ monthStartDay: Number(e.target.value) })}
              options={MONTH_DAYS}
            />
          </FieldWrapper>

          <FieldWrapper label="Timezone" htmlFor="pref-timezone">
            <Select
              id="pref-timezone"
              value={prefs.timezone}
              onChange={(e) => patchPreference({ timezone: e.target.value })}
              options={timezoneOptions}
            />
          </FieldWrapper>

          <FieldWrapper
            label="Default Account"
            htmlFor="pref-default-account"
            hint="Pre-filled when logging new expenses or income"
          >
            <div className="flex items-center gap-2">
              <Landmark className="h-4 w-4 text-fg-muted shrink-0" aria-hidden="true" />
              <Select
                id="pref-default-account"
                value={prefs.defaultAccountId ?? ''}
                onChange={(e) =>
                  patchPreference({ defaultAccountId: e.target.value || null })
                }
                options={accountOptions}
              />
            </div>
          </FieldWrapper>
        </div>
      </Card>
    </div>
  );
}
