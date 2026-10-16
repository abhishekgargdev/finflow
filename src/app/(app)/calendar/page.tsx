import type { Metadata } from 'next';
import { CalendarWorkspace } from '@/modules/bills/components/calendar-workspace';

export const metadata: Metadata = {
  title: 'Financial Calendar',
  description:
    'Interactive month, week, and agenda calendar for bills, subscriptions, EMIs, credit-card due dates, loan dues, salary days, and SIPs.',
};

export default function CalendarPage() {
  return <CalendarWorkspace />;
}
