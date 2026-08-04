'use client';

import { Check, LayoutGrid, Monitor, Moon, Sparkles, Sun } from 'lucide-react';
import { Card } from '@/components/ui/card';
import {
  ACCENT_COLOR_OPTIONS,
  type AccentColorKey,
  type ReducedMotionMode,
  type SettingsThemeMode,
  type UiDensityMode,
} from '@/constants/settings';
import { cn } from '@/lib/utils';
import { useUpdateSettingsMutation } from '../hooks';
import type { UserSettingsDTO } from '../schema';

interface AppearanceTabProps {
  settings: UserSettingsDTO;
}

const THEME_OPTIONS: readonly {
  id: SettingsThemeMode;
  label: string;
  description: string;
  icon: typeof Moon;
}[] = [
  { id: 'dark', label: 'Deep Navy Dark', description: 'Low-glare fintech cockpit', icon: Moon },
  { id: 'light', label: 'Crisp Light', description: 'High-contrast daylight surfaces', icon: Sun },
  { id: 'system', label: 'Match System', description: 'Follow OS theme automatically', icon: Monitor },
];

const MOTION_OPTIONS: readonly { id: ReducedMotionMode; label: string; description: string }[] = [
  { id: 'system', label: 'Follow OS', description: 'Respect prefers-reduced-motion' },
  { id: 'always', label: 'Reduce Motion', description: 'Minimize transitions & animations' },
  { id: 'never', label: 'Full Motion', description: 'Enable smooth micro-interactions' },
];

const DENSITY_OPTIONS: readonly { id: UiDensityMode; label: string; description: string }[] = [
  {
    id: 'comfortable',
    label: 'Comfortable',
    description: 'Generous breathing room for dashboards and cards',
  },
  {
    id: 'compact',
    label: 'Compact',
    description: 'Tighter rows and padding to scan denser ledgers',
  },
];

export function AppearanceTab({ settings }: AppearanceTabProps) {
  const updateSettings = useUpdateSettingsMutation({ silentSuccess: true });
  const appearance = settings.appearance;

  const updateAppearance = (next: Partial<UserSettingsDTO['appearance']>) => {
    updateSettings.mutate({ appearance: next });
  };

  return (
    <div className="space-y-6">
      <Card padding="lg" className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-fg">Theme Mode</h2>
          <p className="text-xs text-fg-muted mt-0.5">
            Switches instantly and syncs across all your signed-in browsers.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="radiogroup" aria-label="Theme mode">
          {THEME_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = appearance.theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => updateAppearance({ theme: opt.id })}
                className={cn(
                  'min-h-[44px] rounded-xl border p-4 text-left transition-colors cursor-pointer',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  active
                    ? 'border-accent bg-accent-soft/60 text-fg'
                    : 'border-line bg-surface-subtle/40 text-fg-muted hover:text-fg hover:border-line-strong',
                )}
              >
                <div className="flex items-center justify-between">
                  <Icon className={cn('h-4 w-4', active ? 'text-accent' : 'text-fg-muted')} />
                  {active ? <Check className="h-4 w-4 text-accent" /> : null}
                </div>
                <div className="text-sm font-semibold text-fg mt-3">{opt.label}</div>
                <div className="text-xs text-fg-muted mt-0.5">{opt.description}</div>
              </button>
            );
          })}
        </div>
      </Card>

      <Card padding="lg" className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-fg">Accent Palette</h2>
          <p className="text-xs text-fg-muted mt-0.5">
            Customize primary buttons, active tabs, and focus indicators while preserving green/red P&amp;L semantics.
          </p>
        </div>

        <div
          className="grid grid-cols-2 sm:grid-cols-3 gap-3"
          role="radiogroup"
          aria-label="Accent color"
        >
          {ACCENT_COLOR_OPTIONS.map((opt) => {
            const active = appearance.accentColor === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => updateAppearance({ accentColor: opt.id as AccentColorKey })}
                className={cn(
                  'min-h-[44px] flex items-center justify-between rounded-xl border px-3.5 py-2.5 transition-colors cursor-pointer',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  active
                    ? 'border-accent bg-accent-soft/50 text-fg'
                    : 'border-line bg-surface-subtle/40 text-fg-muted hover:text-fg hover:border-line-strong',
                )}
              >
                <span className="inline-flex items-center gap-2.5 text-sm font-medium text-fg">
                  <span className={cn('h-3.5 w-3.5 rounded-full shrink-0', opt.swatchClass)} />
                  {opt.label}
                </span>
                {active ? <Check className="h-4 w-4 text-accent shrink-0" /> : null}
              </button>
            );
          })}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card padding="lg" className="space-y-4">
          <div>
            <h2 className="text-base font-semibold text-fg flex items-center gap-2">
              <LayoutGrid className="h-4 w-4 text-accent" aria-hidden="true" />
              Interface Density
            </h2>
            <p className="text-xs text-fg-muted mt-0.5">
              Choose how tightly tables and metric cards pack information.
            </p>
          </div>
          <div className="space-y-2.5" role="radiogroup" aria-label="Interface density">
            {DENSITY_OPTIONS.map((opt) => {
              const active = appearance.density === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => updateAppearance({ density: opt.id })}
                  className={cn(
                    'w-full min-h-[44px] flex items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer',
                    active
                      ? 'border-accent bg-accent-soft/50'
                      : 'border-line bg-surface-subtle/40 hover:border-line-strong',
                  )}
                >
                  <div>
                    <div className="text-sm font-medium text-fg">{opt.label}</div>
                    <div className="text-xs text-fg-muted">{opt.description}</div>
                  </div>
                  {active ? <Check className="h-4 w-4 text-accent shrink-0" /> : null}
                </button>
              );
            })}
          </div>
        </Card>

        <Card padding="lg" className="space-y-4">
          <div>
            <h2 className="text-base font-semibold text-fg flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />
              Motion & Transitions
            </h2>
            <p className="text-xs text-fg-muted mt-0.5">
              Control animated transitions, number counters, and chart draw-ins.
            </p>
          </div>
          <div className="space-y-2.5" role="radiogroup" aria-label="Motion preference">
            {MOTION_OPTIONS.map((opt) => {
              const active = appearance.reducedMotion === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => updateAppearance({ reducedMotion: opt.id })}
                  className={cn(
                    'w-full min-h-[44px] flex items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer',
                    active
                      ? 'border-accent bg-accent-soft/50'
                      : 'border-line bg-surface-subtle/40 hover:border-line-strong',
                  )}
                >
                  <div>
                    <div className="text-sm font-medium text-fg">{opt.label}</div>
                    <div className="text-xs text-fg-muted">{opt.description}</div>
                  </div>
                  {active ? <Check className="h-4 w-4 text-accent shrink-0" /> : null}
                </button>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
