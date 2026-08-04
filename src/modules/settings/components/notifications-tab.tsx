'use client';

import { Bell, BellRing, Clock, Mail, Send, Smartphone, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { FieldWrapper } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import type { EmailDigestMode } from '@/constants/notifications';
import { NOTIFICATION_TYPE_LIST, type NotificationTypeKey } from '@/constants/settings';
import { cn } from '@/lib/utils';
import {
  usePushSubscriptionsQuery,
  useSendTestPushMutation,
  useSubscribePushMutation,
  useUnsubscribePushMutation,
  useUpdateSettingsMutation,
} from '../hooks';
import type { UserSettingsDTO } from '../schema';

interface NotificationsTabProps {
  settings: UserSettingsDTO;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function NotificationsTab({ settings }: NotificationsTabProps) {
  const { toast } = useToast();
  const [subscribingBrowser, setSubscribingBrowser] = useState(false);

  const updateSettings = useUpdateSettingsMutation({ silentSuccess: true });
  const pushQuery = usePushSubscriptionsQuery(true);
  const subscribePush = useSubscribePushMutation();
  const unsubscribePush = useUnsubscribePushMutation();
  const sendTestPush = useSendTestPushMutation();

  const { channels, quietHours, emailDigestMode, webPushConfigured, vapidPublicKey } =
    settings.notifications;
  const subscriptions = pushQuery.data ?? [];

  const handleChannelToggle = (
    type: NotificationTypeKey,
    channel: 'inApp' | 'email' | 'push',
    value: boolean,
  ) => {
    const current = channels[type];
    updateSettings.mutate({
      notifications: {
        channels: {
          [type]: {
            ...current,
            [channel]: value,
          },
        },
      },
    });
  };

  const handleEnableBrowserPush = async () => {
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window)
    ) {
      toast({
        title: 'Push not supported',
        description: 'This browser does not support Web Push notifications.',
        variant: 'warning',
      });
      return;
    }

    if (!vapidPublicKey) {
      toast({
        title: 'VAPID keys required',
        description: 'Set NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY on the server.',
        variant: 'warning',
      });
      return;
    }

    setSubscribingBrowser(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        toast({
          title: 'Notification permission blocked',
          description: 'Allow notifications in your browser address bar to subscribe.',
          variant: 'warning',
        });
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      const subscription =
        existing ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        }));

      const json = subscription.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error('Browser did not return valid Web Push encryption keys.');
      }

      await subscribePush.mutateAsync({
        endpoint: json.endpoint,
        keys: {
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
        },
      });
    } catch (error) {
      toast({
        title: 'Browser push subscription failed',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setSubscribingBrowser(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card padding="lg" className="space-y-5">
        <div className="border-b border-line pb-4">
          <h2 className="text-base font-semibold text-fg flex items-center gap-2">
            <Bell className="h-4 w-4 text-accent" aria-hidden="true" />
            Alert Channels Matrix
          </h2>
          <p className="text-xs text-fg-muted mt-0.5">
            Fine-tune which alerts appear inside FinFlow, arrive by email, or ping your subscribed devices.
          </p>
        </div>

        <div className="hidden md:grid grid-cols-[1fr_84px_84px_84px] items-center gap-3 px-1 text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">
          <span>Notification Type</span>
          <span className="text-center">In-App</span>
          <span className="text-center">Email</span>
          <span className="text-center">Push</span>
        </div>

        <div className="divide-y divide-line">
          {NOTIFICATION_TYPE_LIST.map((item) => {
            const state = channels[item.key];
            return (
              <div
                key={item.key}
                className="py-3.5 grid grid-cols-1 md:grid-cols-[1fr_84px_84px_84px] items-center gap-3"
              >
                <div>
                  <div className="text-sm font-medium text-fg">{item.label}</div>
                  <div className="text-xs text-fg-muted mt-0.5">{item.description}</div>
                </div>

                <div className="flex items-center justify-between md:justify-center gap-2">
                  <span className="text-xs text-fg-muted md:hidden">In-App</span>
                  <Switch
                    id={`notif-${item.key}-inApp`}
                    checked={state.inApp}
                    onCheckedChange={(checked) => handleChannelToggle(item.key, 'inApp', checked)}
                  />
                </div>

                <div className="flex items-center justify-between md:justify-center gap-2">
                  <span className="text-xs text-fg-muted md:hidden">Email</span>
                  <Switch
                    id={`notif-${item.key}-email`}
                    checked={state.email}
                    onCheckedChange={(checked) => handleChannelToggle(item.key, 'email', checked)}
                  />
                </div>

                <div className="flex items-center justify-between md:justify-center gap-2">
                  <span className="text-xs text-fg-muted md:hidden">Push</span>
                  <Switch
                    id={`notif-${item.key}-push`}
                    checked={state.push}
                    onCheckedChange={(checked) => handleChannelToggle(item.key, 'push', checked)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card padding="lg" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-fg flex items-center gap-2">
              <Clock className="h-4 w-4 text-accent" aria-hidden="true" />
              Quiet Hours
            </h2>
            <p className="text-xs text-fg-muted mt-0.5">
              Pause non-critical push and email notifications during rest hours ({settings.preferences.timezone}).
            </p>
          </div>
          <Switch
            id="quiet-hours-toggle"
            checked={quietHours.enabled}
            onCheckedChange={(checked) =>
              updateSettings.mutate({
                notifications: { quietHours: { enabled: checked } },
              })
            }
          />
        </div>

        {quietHours.enabled ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-line">
            <FieldWrapper label="Start Time (24h)" htmlFor="quiet-start">
              <Input
                id="quiet-start"
                type="time"
                value={quietHours.start}
                onChange={(e) =>
                  updateSettings.mutate({
                    notifications: { quietHours: { start: e.target.value } },
                  })
                }
              />
            </FieldWrapper>
            <FieldWrapper label="End Time (24h)" htmlFor="quiet-end">
              <Input
                id="quiet-end"
                type="time"
                value={quietHours.end}
                onChange={(e) =>
                  updateSettings.mutate({
                    notifications: { quietHours: { end: e.target.value } },
                  })
                }
              />
            </FieldWrapper>
          </div>
        ) : null}
      </Card>

      <Card padding="lg" className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-fg flex items-center gap-2">
            <Mail className="h-4 w-4 text-accent" aria-hidden="true" />
            Email Delivery Cadence
          </h2>
          <p className="text-xs text-fg-muted mt-0.5">
            Send alert emails immediately or group non-critical emails into one daily morning digest.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(
            [
              {
                id: 'instant' as EmailDigestMode,
                title: 'Instant Emails',
                desc: 'Deliver alert emails as soon as events happen (respects quiet hours).',
              },
              {
                id: 'daily_digest' as EmailDigestMode,
                title: 'Daily Digest Batch',
                desc: 'Combine non-critical alerts into one clean daily summary email.',
              },
            ] as const
          ).map((option) => {
            const active = (emailDigestMode ?? 'instant') === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() =>
                  updateSettings.mutate({
                    notifications: { emailDigestMode: option.id },
                  })
                }
                className={cn(
                  'text-left rounded-xl border p-3.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  active
                    ? 'border-accent bg-accent-soft/40'
                    : 'border-line bg-surface hover:border-line-strong',
                )}
              >
                <div className="text-sm font-medium text-fg">{option.title}</div>
                <div className="text-xs text-fg-muted mt-1 leading-relaxed">{option.desc}</div>
              </button>
            );
          })}
        </div>
      </Card>

      <Card padding="lg" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-4">
          <div>
            <h2 className="text-base font-semibold text-fg flex items-center gap-2">
              <BellRing className="h-4 w-4 text-accent" aria-hidden="true" />
              Web Push Devices (VAPID)
            </h2>
            <p className="text-xs text-fg-muted mt-0.5">
              {webPushConfigured
                ? 'Receive real-time PWA notifications even when FinFlow is closed.'
                : 'Configure NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY to enable Web Push delivery.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="primary"
              size="sm"
              leftIcon={<Smartphone className="h-4 w-4" />}
              loading={subscribingBrowser || subscribePush.isPending}
              disabled={!webPushConfigured}
              onClick={handleEnableBrowserPush}
            >
              Enable on this device
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<Send className="h-4 w-4" />}
              loading={sendTestPush.isPending}
              onClick={() => sendTestPush.mutate()}
            >
              Send test notification
            </Button>
          </div>
        </div>

        {subscriptions.length === 0 ? (
          <p className="text-xs text-fg-muted">
            No browsers are currently subscribed to Web Push alerts.
          </p>
        ) : (
          <div className="divide-y divide-line">
            {subscriptions.map((sub) => (
              <div key={sub.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-fg truncate">{sub.deviceLabel}</div>
                  <div className="text-xs text-fg-muted tabular-nums">
                    Added {new Date(sub.createdAt).toLocaleDateString()}
                    {sub.lastNotifiedAt
                      ? ` · Last notified ${new Date(sub.lastNotifiedAt).toLocaleDateString()}`
                      : ''}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  leftIcon={<Trash2 className="h-4 w-4" />}
                  loading={unsubscribePush.isPending}
                  onClick={() => unsubscribePush.mutate(sub.endpoint)}
                >
                  Remove
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
