import {
  ArrowDownLeft,
  ArrowUpRight,
  Database,
  FileSpreadsheet,
  FolderLock,
  HandCoins,
  KeyRound,
  LayoutDashboard,
  Lock,
  PiggyBank,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import type { MarketingIconName } from '@/content/landing';

const ICON_MAP = {
  'layout-dashboard': LayoutDashboard,
  'arrow-up-right': ArrowUpRight,
  'arrow-down-left': ArrowDownLeft,
  wallet: Wallet,
  'piggy-bank': PiggyBank,
  'trending-up': TrendingUp,
  'hand-coins': HandCoins,
  users: Users,
  sparkles: Sparkles,
  'file-spreadsheet': FileSpreadsheet,
  'folder-lock': FolderLock,
  smartphone: Smartphone,
  'shield-check': ShieldCheck,
  lock: Lock,
  'key-round': KeyRound,
  database: Database,
  'refresh-cw': RefreshCw,
} as const;

export function MarketingIcon({
  name,
  className = 'h-5 w-5',
}: {
  name: MarketingIconName;
  className?: string;
}) {
  const Icon = ICON_MAP[name];
  return <Icon className={className} aria-hidden="true" />;
}
