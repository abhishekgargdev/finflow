import { Suspense } from 'react';
import {
  SettingsWorkspace,
  SettingsWorkspaceSkeleton,
} from '@/modules/settings/components/settings-workspace';

export const metadata = {
  title: 'Settings',
  description:
    'Manage FinFlow profile, currency preferences, appearance, notifications, security, TOTP 2FA, AI advisor, Google Sheets, and workspace data.',
};

export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsWorkspaceSkeleton />}>
      <SettingsWorkspace />
    </Suspense>
  );
}
