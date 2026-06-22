import { AdvisorWorkspace } from '@/modules/advisor/components/advisor-workspace';

export const metadata = {
  title: 'AI Financial Advisor',
  description:
    'Streaming context-aware financial coaching, proactive insights, goal planning, and what-if simulations.',
};

export default function AdvisorPage() {
  return <AdvisorWorkspace />;
}
