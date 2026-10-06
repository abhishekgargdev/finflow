import type { Metadata } from 'next';
import { NotificationsWorkspace } from '@/modules/notifications/components';

export const metadata: Metadata = {
  title: 'Notifications · FinFlow',
  description: 'Review budget alerts, due dates, investment updates, group activity, and AI insights.',
};

export default function NotificationsPage() {
  return <NotificationsWorkspace />;
}
