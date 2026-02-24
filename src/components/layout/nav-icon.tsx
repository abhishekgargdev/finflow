import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRightLeft,
  ArrowUpRight,
  BarChart3,
  Bell,
  BookOpen,
  Calculator,
  CalendarDays,
  FileSpreadsheet,
  FolderLock,
  HandCoins,
  History,
  Landmark,
  LayoutDashboard,
  LineChart,
  PiggyBank,
  ReceiptText,
  ScanLine,
  Settings,
  ShieldCheck,
  Sparkles,
  Tags,
  Target,
  Trash2,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import type { NavIconKey } from '@/config/navigation';

const ICON_MAP: Record<NavIconKey, typeof LayoutDashboard> = {
  'layout-dashboard': LayoutDashboard,
  'arrow-up-right': ArrowUpRight,
  'arrow-down-left': ArrowDownLeft,
  'arrow-left-right': ArrowLeftRight,
  'arrow-right-left': ArrowRightLeft,
  wallet: Wallet,
  tags: Tags,
  'piggy-bank': PiggyBank,
  receipt: ReceiptText,
  'calendar-days': CalendarDays,
  users: Users,
  'hand-coins': HandCoins,
  'trending-up': TrendingUp,
  landmark: Landmark,
  sparkles: Sparkles,
  'file-spreadsheet': FileSpreadsheet,
  'folder-lock': FolderLock,
  'bar-chart-3': BarChart3,
  'line-chart': LineChart,
  bell: Bell,
  history: History,
  'trash-2': Trash2,
  settings: Settings,
  'book-open': BookOpen,
  target: Target,
  calculator: Calculator,
  'shield-check': ShieldCheck,
  'scan-line': ScanLine,
};

export function NavIcon({
  icon,
  className = 'h-4 w-4',
}: {
  icon: NavIconKey;
  className?: string;
}) {
  const Icon = ICON_MAP[icon];
  return <Icon className={className} aria-hidden="true" />;
}
