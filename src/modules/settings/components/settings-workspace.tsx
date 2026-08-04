'use client';

import {
  Bell,
  Bot,
  Database,
  ListChecks,
  Palette,
  Plug,
  Shield,
  SlidersHorizontal,
  User,
  type LucideIcon,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { Illustration, IllustrationFrame } from '@/components/illustrations';
import { Skeleton } from '@/components/ui/skeleton';
import { SETTINGS_TABS, SETTINGS_TAB_IDS, type SettingsTabId } from '@/constants/settings';
import { cn } from '@/lib/utils';
import { useCurrency } from '@/providers/currency-provider';
import { useTheme } from '@/providers/theme-provider';
import { useSettingsQuery } from '../hooks';
import { AiTab } from './ai-tab';
import { AppearanceTab } from './appearance-tab';
import { DataTab } from './data-tab';
import { IntegrationsTab } from './integrations-tab';
import { ManageListsTab } from './manage-lists-tab';
import { NotificationsTab } from './notifications-tab';
import { PreferencesTab } from './preferences-tab';
import { ProfileTab } from './profile-tab';
import { SecurityTab } from './security-tab';

const TAB_ICONS: Record<SettingsTabId, LucideIcon> = {
  profile: User,
  preferences: SlidersHorizontal,
  appearance: Palette,
  notifications: Bell,
  security: Shield,
  ai: Bot,
  integrations: Plug,
  data: Database,
  lists: ListChecks,
};

function resolveTab(raw: string | null): SettingsTabId {
  if (raw && (SETTINGS_TAB_IDS as readonly string[]).includes(raw)) {
    return raw as SettingsTabId;
  }
  return 'profile';
}

export function SettingsWorkspaceSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="flex flex-col lg:flex-row gap-6">
        <div className="lg:w-60 shrink-0 space-y-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full rounded-xl" />
          ))}
        </div>
        <div className="flex-1 space-y-6">
          <Skeleton className="h-64 w-full rounded-2xl" />
          <Skeleton className="h-52 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

export function SettingsWorkspace() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const prefersReducedMotion = useReducedMotion();
  const { setTheme, setAccentColor, setDensity, setReducedMotion } = useTheme();
  const { setCurrency } = useCurrency();
  const hydratedOnceRef = useRef(false);

  const activeTab = resolveTab(searchParams.get('tab'));
  const activeMeta = SETTINGS_TABS.find((t) => t.id === activeTab) ?? SETTINGS_TABS[0];

  const settingsQuery = useSettingsQuery();

  useEffect(() => {
    if (!settingsQuery.data || hydratedOnceRef.current) return;
    hydratedOnceRef.current = true;
    const { appearance, preferences } = settingsQuery.data;
    setTheme(appearance.theme);
    setAccentColor(appearance.accentColor);
    setDensity(appearance.density);
    setReducedMotion(appearance.reducedMotion);
    setCurrency(preferences.currency);
  }, [
    settingsQuery.data,
    setTheme,
    setAccentColor,
    setDensity,
    setReducedMotion,
    setCurrency,
  ]);

  const handleSelectTab = (tabId: SettingsTabId) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', tabId);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  if (settingsQuery.isLoading) {
    return <SettingsWorkspaceSkeleton />;
  }

  if (settingsQuery.isError || !settingsQuery.data) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Settings"
          description="Configure your FinFlow profile, currency, appearance, notifications, security, AI, and integrations."
        />
        <ErrorState
          title="Could not load settings"
          message="We could not fetch your workspace preferences. Check your connection and retry."
          onRetry={() => void settingsQuery.refetch()}
        />
      </div>
    );
  }

  const settings = settingsQuery.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description={activeMeta.description}
        actions={
          <IllustrationFrame size="sm" tone="accent" floating={false} className="hidden sm:inline-flex">
            <Illustration name="settingsGear" size="xs" decorative animated={false} />
          </IllustrationFrame>
        }
      />

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        <nav
          aria-label="Settings sections"
          className="w-full lg:w-60 shrink-0 -mx-1 px-1 lg:mx-0 lg:px-0 overflow-x-auto lg:overflow-visible"
        >
          <div className="flex lg:flex-col gap-1.5 min-w-max lg:min-w-0 pb-1 lg:pb-0">
            {SETTINGS_TABS.map((tab) => {
              const Icon = TAB_ICONS[tab.id];
              const isActive = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleSelectTab(tab.id)}
                  className={cn(
                    'min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                    isActive
                      ? 'bg-accent-soft text-accent border border-accent/30'
                      : 'text-fg-muted hover:text-fg hover:bg-surface-subtle/70 border border-transparent',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="flex-1 min-w-0 w-full">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTab}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
            >
              {activeTab === 'profile' ? <ProfileTab settings={settings} /> : null}
              {activeTab === 'preferences' ? <PreferencesTab settings={settings} /> : null}
              {activeTab === 'appearance' ? <AppearanceTab settings={settings} /> : null}
              {activeTab === 'notifications' ? <NotificationsTab settings={settings} /> : null}
              {activeTab === 'security' ? <SecurityTab settings={settings} /> : null}
              {activeTab === 'ai' ? <AiTab settings={settings} /> : null}
              {activeTab === 'integrations' ? <IntegrationsTab /> : null}
              {activeTab === 'data' ? <DataTab settings={settings} /> : null}
              {activeTab === 'lists' ? <ManageListsTab settings={settings} /> : null}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
