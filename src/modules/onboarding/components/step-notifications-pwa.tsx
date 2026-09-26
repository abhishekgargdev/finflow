'use client';

import { Bell, CheckCircle2, Download, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { Illustration, IllustrationFrame } from '@/components/illustrations';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { usePWAInstall } from '@/hooks/use-pwa-install';

interface NotificationPrefsDraft {
  budgetAlertsEmail: boolean;
  billRemindersEmail: boolean;
  weeklyReportEmail: boolean;
  pushEnabled: boolean;
}

interface StepNotificationsPwaProps {
  prefs: NotificationPrefsDraft;
  onChangePrefs: (next: NotificationPrefsDraft) => void;
  disabled?: boolean;
}

export function StepNotificationsPwa({
  prefs,
  onChangePrefs,
  disabled = false,
}: StepNotificationsPwaProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [pushStatus, setPushStatus] = useState<'idle' | 'granted' | 'denied' | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    return 'idle';
  });

  const requestBrowserPush = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPushStatus('unsupported');
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      setPushStatus('granted');
      onChangePrefs({ ...prefs, pushEnabled: true });
    } else {
      setPushStatus('denied');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <p className="text-xs font-medium text-accent">Step 6 of 8 · Optional</p>
          <h2 className="text-2xl font-semibold tracking-tight text-fg">
            Enable notifications &amp; install FinFlow
          </h2>
          <p className="text-sm text-fg-muted max-w-2xl">
            Stay ahead of 80% budget alerts, credit card dues, and offline receipt capture. You can
            adjust quiet hours and channels anytime in Settings.
          </p>
        </div>
        <IllustrationFrame size="sm" tone="info" floating={false} className="self-start sm:self-center">
          <Illustration name="mobilePwaPhone" size="sm" decorative animated={false} />
        </IllustrationFrame>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Notification channels */}
        <div className="rounded-xl border border-line bg-surface-subtle/30 p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Bell className="h-4 w-4 text-accent" aria-hidden="true" />
            Smart Reminders
          </div>

          <div className="space-y-3">
            <Checkbox
              id="notif-budget-alerts"
              checked={prefs.budgetAlertsEmail}
              disabled={disabled}
              onChange={(e) => onChangePrefs({ ...prefs, budgetAlertsEmail: e.target.checked })}
              label="Budget threshold alerts (80% & 100%)"
            />
            <Checkbox
              id="notif-bill-reminders"
              checked={prefs.billRemindersEmail}
              disabled={disabled}
              onChange={(e) => onChangePrefs({ ...prefs, billRemindersEmail: e.target.checked })}
              label="Upcoming bills, EMIs & document expiry alerts"
            />
            <Checkbox
              id="notif-weekly-report"
              checked={prefs.weeklyReportEmail}
              disabled={disabled}
              onChange={(e) => onChangePrefs({ ...prefs, weeklyReportEmail: e.target.checked })}
              label="Weekly cash-flow & AI insights digest"
            />
          </div>

          <div className="pt-2 border-t border-line flex items-center justify-between gap-3">
            <span className="text-xs text-fg-muted">
              {pushStatus === 'granted'
                ? 'Browser push permission granted.'
                : pushStatus === 'denied'
                  ? 'Push blocked in browser settings.'
                  : pushStatus === 'unsupported'
                    ? 'Browser push not supported on this device.'
                    : 'Allow instant push notifications'}
            </span>
            {pushStatus === 'idle' ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={disabled}
                onClick={() => void requestBrowserPush()}
              >
                Allow Push
              </Button>
            ) : pushStatus === 'granted' ? (
              <CheckCircle2 className="h-4 w-4 text-gain shrink-0" aria-hidden="true" />
            ) : null}
          </div>
        </div>

        {/* Install PWA card */}
        <div className="rounded-xl border border-line bg-surface-subtle/30 p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-fg">
              <Smartphone className="h-4 w-4 text-gain" aria-hidden="true" />
              Install FinFlow App (PWA)
            </div>
            <p className="text-xs text-fg-muted leading-relaxed">
              Launch full-screen from your home screen or desktop dock, use Add Expense / Scan
              Receipt shortcuts, and log transactions completely offline.
            </p>
          </div>

          {isInstalled ? (
            <div className="flex items-center gap-2 text-xs font-medium text-gain">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              FinFlow is already installed on this device.
            </div>
          ) : isInstallable ? (
            <Button
              type="button"
              variant="primary"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={() => void install()}
            >
              Install FinFlow Now
            </Button>
          ) : isIOS ? (
            <p className="text-xs text-fg-secondary leading-relaxed">
              On iOS Safari, tap <strong>Share</strong> and choose{' '}
              <strong>Add to Home Screen</strong> to install FinFlow.
            </p>
          ) : (
            <p className="text-xs text-fg-muted leading-relaxed">
              Use your browser&apos;s address-bar install button or Command Palette (
              <kbd className="rounded border border-line px-1 py-0.5 text-[10px]">Ctrl+K</kbd>)
              anytime to install.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
