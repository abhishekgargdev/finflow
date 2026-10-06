'use client';

import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  FileSpreadsheet,
  HandCoins,
  Info,
  PiggyBank,
  Receipt,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import type { NotificationSeverity, NotificationType } from '@/constants/notifications';
import { cn } from '@/lib/utils';

const TYPE_ICON_MAP: Record<NotificationType, typeof Bell> = {
  budget_alert: PiggyBank,
  bill_due: Receipt,
  loan_due: HandCoins,
  investment_alert: TrendingUp,
  goal_progress: Target,
  ai_insight: Sparkles,
  group_invite: UserPlus,
  group_settlement: Users,
  import_done: FileSpreadsheet,
  security: ShieldAlert,
  system: Bell,
};

const SEVERITY_ICON_CLASS: Record<NotificationSeverity, string> = {
  info: 'bg-accent-soft text-accent',
  success: 'bg-gain/15 text-gain',
  warning: 'bg-amber-500/15 text-amber-500',
  critical: 'bg-loss/15 text-loss',
};

export const SEVERITY_LABEL: Record<NotificationSeverity, string> = {
  info: 'Info',
  success: 'Update',
  warning: 'Warning',
  critical: 'Action required',
};

export const SEVERITY_TEXT_CLASS: Record<NotificationSeverity, string> = {
  info: 'text-fg-muted',
  success: 'text-gain',
  warning: 'text-amber-500',
  critical: 'text-loss',
};

export function NotificationTypeIcon({
  type,
  severity,
  size = 'md',
}: {
  type: NotificationType;
  severity: NotificationSeverity;
  size?: 'sm' | 'md';
}) {
  const Icon = TYPE_ICON_MAP[type] ?? Bell;
  return (
    <span
      className={cn(
        'shrink-0 rounded-xl flex items-center justify-center',
        size === 'sm' ? 'h-8 w-8' : 'h-10 w-10',
        SEVERITY_ICON_CLASS[severity],
      )}
      aria-hidden="true"
    >
      <Icon className={size === 'sm' ? 'h-4 w-4' : 'h-[18px] w-[18px]'} />
    </span>
  );
}

export function SeverityInlineIcon({ severity }: { severity: NotificationSeverity }) {
  if (severity === 'critical' || severity === 'warning') {
    return <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />;
  }
  if (severity === 'success') {
    return <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />;
  }
  return <Info className="h-3 w-3 shrink-0" aria-hidden="true" />;
}
