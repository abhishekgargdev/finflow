'use client';

import { Calculator, Lightbulb, MessageSquare, SlidersHorizontal, Target } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { PageHeader } from '@/components/common/page-header';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { AdvisorChatPanel } from './advisor-chat-panel';
import { AdvisorGoalsPanel } from './advisor-goals-panel';
import { AdvisorInsightsPanel } from './advisor-insights-panel';
import { AdvisorSettingsCard } from './advisor-settings-card';
import { AdvisorSimulatorPanel } from './advisor-simulator-panel';

type AdvisorTab = 'chat' | 'insights' | 'goals' | 'simulator';

const TABS: ReadonlyArray<{ id: AdvisorTab; label: string; icon: typeof MessageSquare }> = [
  { id: 'chat', label: 'Advisor Chat', icon: MessageSquare },
  { id: 'insights', label: 'Weekly Insights', icon: Lightbulb },
  { id: 'goals', label: 'Goals & Plans', icon: Target },
  { id: 'simulator', label: 'What-If Simulator', icon: Calculator },
];

function AdvisorWorkspaceInner() {
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get('tab') as AdvisorTab | null;
  const resolvedInitial: AdvisorTab =
    initialTabParam && TABS.some((t) => t.id === initialTabParam) ? initialTabParam : 'chat';

  const [activeTab, setActiveTab] = useState<AdvisorTab>(resolvedInitial);
  const [showControls, setShowControls] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Financial Advisor"
        description="Context-aware coaching, proactive insights, goal roadmaps, and deterministic what-if simulations grounded in your real FinFlow numbers."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowControls((prev) => !prev)}
            leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />}
          >
            {showControls ? 'Hide AI Controls' : 'AI Privacy & Usage'}
          </Button>
        }
      />

      {showControls ? <AdvisorSettingsCard /> : null}

      <div
        role="tablist"
        aria-label="AI Advisor workspace sections"
        className="inline-flex items-center gap-1 rounded-xl bg-surface-subtle p-1 border border-line overflow-x-auto max-w-full"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'min-h-[40px] px-3.5 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer',
                active
                  ? 'bg-surface text-fg shadow-xs border border-line'
                  : 'text-fg-muted hover:text-fg',
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div>
        {activeTab === 'chat' ? <AdvisorChatPanel /> : null}
        {activeTab === 'insights' ? <AdvisorInsightsPanel /> : null}
        {activeTab === 'goals' ? <AdvisorGoalsPanel /> : null}
        {activeTab === 'simulator' ? <AdvisorSimulatorPanel /> : null}
      </div>
    </div>
  );
}

export function AdvisorWorkspace() {
  return (
    <Suspense fallback={null}>
      <AdvisorWorkspaceInner />
    </Suspense>
  );
}
