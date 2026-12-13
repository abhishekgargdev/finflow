'use client';

import { ArrowLeftRight, BarChart3, PiggyBank, Settings, TrendingUp, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { EmptyState, PageHeader } from '@/components/common';
import { useToast } from '@/components/ui/toast';

interface ModuleWorkspaceViewProps {
  title: string;
  description: string;
  emptyTitle: string;
  emptyDescription: string;
  iconKey: 'transactions' | 'accounts' | 'budgets' | 'investments' | 'reports' | 'settings';
}

const ICONS: Record<ModuleWorkspaceViewProps['iconKey'], ReactNode> = {
  transactions: <ArrowLeftRight className="h-5 w-5" />,
  accounts: <Wallet className="h-5 w-5" />,
  budgets: <PiggyBank className="h-5 w-5" />,
  investments: <TrendingUp className="h-5 w-5" />,
  reports: <BarChart3 className="h-5 w-5" />,
  settings: <Settings className="h-5 w-5" />,
};

export function ModuleWorkspaceView({
  title,
  description,
  emptyTitle,
  emptyDescription,
  iconKey,
}: ModuleWorkspaceViewProps) {
  const { toast } = useToast();

  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} />
      <EmptyState
        icon={ICONS[iconKey]}
        title={emptyTitle}
        description={emptyDescription}
        actionLabel="Check Foundation Status"
        onAction={() =>
          toast({
            variant: 'info',
            title: `${title} module ready`,
            description: 'App shell, BaseRepository, withApi(), and UI kit are wired for this route.',
          })
        }
      />
    </div>
  );
}
