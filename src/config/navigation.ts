import { ROUTES } from '@/constants/routes';
import type { RbacAction, RbacResource, WorkspaceRole } from '@/constants/tenancy';
import type { FeatureFlagKey } from '@/lib/feature-flags';
import { can } from '@/lib/rbac';

export type NavGroupId =
  | 'overview'
  | 'money'
  | 'people'
  | 'wealth'
  | 'tools'
  | 'advisor'
  | 'system';

export type NavIconKey =
  | 'layout-dashboard'
  | 'arrow-up-right'
  | 'arrow-down-left'
  | 'arrow-left-right'
  | 'arrow-right-left'
  | 'wallet'
  | 'tags'
  | 'piggy-bank'
  | 'receipt'
  | 'calendar-days'
  | 'users'
  | 'hand-coins'
  | 'trending-up'
  | 'landmark'
  | 'sparkles'
  | 'file-spreadsheet'
  | 'folder-lock'
  | 'bar-chart-3'
  | 'line-chart'
  | 'bell'
  | 'history'
  | 'trash-2'
  | 'settings'
  | 'book-open'
  | 'target'
  | 'calculator'
  | 'shield-check'
  | 'scan-line';

export interface NavItemConfig {
  id: string;
  label: string;
  href: string;
  matchPath: string;
  icon: NavIconKey;
  group: NavGroupId;
  keywords: string;
  permission?: { action: RbacAction; resource: RbacResource };
  featureFlag?: FeatureFlagKey;
  highlight?: boolean;
}

export interface NavGroupConfig {
  id: NavGroupId;
  label: string;
  collapsible?: boolean;
}

export const NAV_GROUPS: readonly NavGroupConfig[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'money', label: 'Money' },
  { id: 'people', label: 'People' },
  { id: 'wealth', label: 'Wealth' },
  { id: 'tools', label: 'Tools' },
  { id: 'advisor', label: 'AI Advisor' },
  { id: 'system', label: 'Workspace' },
] as const;

export const NAV_ITEMS: readonly NavItemConfig[] = [
  // Overview
  {
    id: 'dashboard',
    label: 'Home',
    href: ROUTES.DASHBOARD,
    matchPath: ROUTES.DASHBOARD,
    icon: 'layout-dashboard',
    group: 'overview',
    keywords: 'overview home summary kpi widgets cashflow',
  },
  {
    id: 'insights',
    label: 'Insights',
    href: ROUTES.INSIGHTS,
    matchPath: ROUTES.INSIGHTS,
    icon: 'line-chart',
    group: 'overview',
    keywords: 'insights studio charts custom analytics explorer',
    featureFlag: 'insightsStudio',
  },
  {
    id: 'reports',
    label: 'Reports',
    href: ROUTES.REPORTS,
    matchPath: ROUTES.REPORTS,
    icon: 'bar-chart-3',
    group: 'overview',
    keywords: 'analytics pdf export cash flow statement p&l',
    permission: { action: 'read', resource: 'report' },
  },

  // Money
  {
    id: 'transactions',
    label: 'Transactions',
    href: ROUTES.TRANSACTIONS,
    matchPath: ROUTES.TRANSACTIONS,
    icon: 'arrow-left-right',
    group: 'money',
    keywords: 'ledger history all expenses income transfers',
    permission: { action: 'read', resource: 'transaction' },
  },
  {
    id: 'accounts',
    label: 'Accounts',
    href: ROUTES.ACCOUNTS,
    matchPath: ROUTES.ACCOUNTS,
    icon: 'wallet',
    group: 'money',
    keywords: 'bank cash wallet credit card balance',
    permission: { action: 'read', resource: 'account' },
  },
  {
    id: 'transfers',
    label: 'Transfers',
    href: `${ROUTES.ACCOUNTS}?action=transfer`,
    matchPath: ROUTES.ACCOUNTS,
    icon: 'arrow-right-left',
    group: 'money',
    keywords: 'transfer move funds bank account self settlement',
    permission: { action: 'read', resource: 'transfer' },
  },
  {
    id: 'expenses',
    label: 'Expenses',
    href: ROUTES.EXPENSES,
    matchPath: ROUTES.EXPENSES,
    icon: 'arrow-up-right',
    group: 'money',
    keywords: 'spend debit transactions receipt bills payments',
    permission: { action: 'read', resource: 'expense' },
  },
  {
    id: 'income',
    label: 'Income',
    href: ROUTES.INCOME,
    matchPath: ROUTES.INCOME,
    icon: 'arrow-down-left',
    group: 'money',
    keywords: 'salary freelance dividend credit earnings',
    permission: { action: 'read', resource: 'income' },
  },
  {
    id: 'categories',
    label: 'Categories',
    href: ROUTES.CATEGORIES,
    matchPath: ROUTES.CATEGORIES,
    icon: 'tags',
    group: 'money',
    keywords: 'tags labels icons taxonomy',
    permission: { action: 'read', resource: 'category' },
  },
  {
    id: 'budgets',
    label: 'Budgets',
    href: ROUTES.BUDGETS,
    matchPath: ROUTES.BUDGETS,
    icon: 'piggy-bank',
    group: 'money',
    keywords: 'limits spending cap alerts monthly',
    permission: { action: 'read', resource: 'budget' },
  },
  {
    id: 'bills',
    label: 'Bills & Subs',
    href: ROUTES.BILLS,
    matchPath: ROUTES.BILLS,
    icon: 'receipt',
    group: 'money',
    keywords: 'subscriptions recurring emi utility rent',
    permission: { action: 'read', resource: 'bill' },
  },
  {
    id: 'calendar',
    label: 'Calendar',
    href: ROUTES.CALENDAR,
    matchPath: ROUTES.CALENDAR,
    icon: 'calendar-days',
    group: 'money',
    keywords: 'schedule due dates timeline sip salary',
  },

  // People
  {
    id: 'groups',
    label: 'Groups',
    href: ROUTES.GROUPS,
    matchPath: ROUTES.GROUPS,
    icon: 'users',
    group: 'people',
    keywords: 'splitwise shared expenses friends settle',
    permission: { action: 'read', resource: 'group' },
  },
  {
    id: 'loans',
    label: 'Loans',
    href: ROUTES.LOANS,
    matchPath: ROUTES.LOANS,
    icon: 'hand-coins',
    group: 'people',
    keywords: 'lending borrowed lent counterparty emi debt',
    permission: { action: 'read', resource: 'loan' },
  },

  // Wealth
  {
    id: 'investments',
    label: 'Investments',
    href: ROUTES.INVESTMENTS,
    matchPath: ROUTES.INVESTMENTS,
    icon: 'trending-up',
    group: 'wealth',
    keywords: 'stocks mutual funds gold crypto sip portfolio xirr',
    permission: { action: 'read', resource: 'investment' },
  },
  {
    id: 'assets',
    label: 'Assets',
    href: `${ROUTES.NET_WORTH}?tab=assets`,
    matchPath: ROUTES.NET_WORTH,
    icon: 'landmark',
    group: 'wealth',
    keywords: 'property real estate vehicle gold fixed asset',
    permission: { action: 'read', resource: 'net_worth' },
  },
  {
    id: 'net-worth',
    label: 'Net Worth',
    href: ROUTES.NET_WORTH,
    matchPath: ROUTES.NET_WORTH,
    icon: 'landmark',
    group: 'wealth',
    keywords: 'assets liabilities wealth valuation snapshot',
    permission: { action: 'read', resource: 'net_worth' },
  },
  {
    id: 'goals',
    label: 'Goals',
    href: `${ROUTES.AI_ADVISOR}?tab=goals`,
    matchPath: ROUTES.AI_ADVISOR,
    icon: 'target',
    group: 'wealth',
    keywords: 'savings target emergency fund milestone retirement',
    permission: { action: 'read', resource: 'goal' },
  },

  // Tools
  {
    id: 'smart-capture',
    label: 'Smart Capture',
    href: `${ROUTES.EXPENSES}?action=scan-receipt`,
    matchPath: ROUTES.EXPENSES,
    icon: 'scan-line',
    group: 'tools',
    keywords: 'receipt scan ocr parse photo bill',
    featureFlag: 'smartCapture',
  },
  {
    id: 'calculators',
    label: 'Calculators',
    href: `${ROUTES.AI_ADVISOR}?tab=simulator`,
    matchPath: ROUTES.AI_ADVISOR,
    icon: 'calculator',
    group: 'tools',
    keywords: 'sip emi loan payoff what-if simulator',
  },
  {
    id: 'tax',
    label: 'Tax',
    href: `${ROUTES.REPORTS}?type=tax_helper`,
    matchPath: ROUTES.REPORTS,
    icon: 'shield-check',
    group: 'tools',
    keywords: 'tax deductible 80c capital gains summary',
    permission: { action: 'read', resource: 'report' },
  },
  {
    id: 'insurance',
    label: 'Insurance',
    href: `${ROUTES.DOCUMENTS}?category=insurance`,
    matchPath: ROUTES.DOCUMENTS,
    icon: 'shield-check',
    group: 'tools',
    keywords: 'policy term health life insurance expiry',
    permission: { action: 'read', resource: 'document' },
  },
  {
    id: 'documents',
    label: 'Documents',
    href: ROUTES.DOCUMENTS,
    matchPath: ROUTES.DOCUMENTS,
    icon: 'folder-lock',
    group: 'tools',
    keywords: 'vault receipts pdf policies warranty expiry',
    permission: { action: 'read', resource: 'document' },
  },
  {
    id: 'import-export',
    label: 'Import & Export',
    href: ROUTES.IMPORT_EXPORT,
    matchPath: ROUTES.IMPORT_EXPORT,
    icon: 'file-spreadsheet',
    group: 'tools',
    keywords: 'excel csv backup restore spreadsheet sheets',
    permission: { action: 'read', resource: 'import_export' },
  },

  // Standalone AI Advisor
  {
    id: 'advisor',
    label: 'AI Advisor',
    href: ROUTES.AI_ADVISOR,
    matchPath: ROUTES.AI_ADVISOR,
    icon: 'sparkles',
    group: 'advisor',
    keywords: 'ai chat coach insights simulate wealth advisor',
    featureFlag: 'aiEnabled',
    highlight: true,
  },

  // Workspace / System
  {
    id: 'notifications',
    label: 'Notifications',
    href: ROUTES.NOTIFICATIONS,
    matchPath: ROUTES.NOTIFICATIONS,
    icon: 'bell',
    group: 'system',
    keywords: 'alerts inbox reminders unread digest',
  },
  {
    id: 'activity',
    label: 'Activity Log',
    href: ROUTES.ACTIVITY,
    matchPath: ROUTES.ACTIVITY,
    icon: 'history',
    group: 'system',
    keywords: 'audit log history trail changes security',
  },
  {
    id: 'trash',
    label: 'Trash',
    href: ROUTES.TRASH,
    matchPath: ROUTES.TRASH,
    icon: 'trash-2',
    group: 'system',
    keywords: 'recycle bin deleted restore recover purge',
  },
  {
    id: 'settings',
    label: 'Settings',
    href: ROUTES.SETTINGS,
    matchPath: ROUTES.SETTINGS,
    icon: 'settings',
    group: 'system',
    keywords: 'profile currency timezone 2fa security notifications theme',
    permission: { action: 'read', resource: 'settings' },
  },
  {
    id: 'help',
    label: 'Help & Docs',
    href: ROUTES.HELP,
    matchPath: ROUTES.HELP,
    icon: 'book-open',
    group: 'system',
    keywords: 'docs documentation faq tour shortcuts support',
  },
] as const;

export const MOBILE_LEFT_TABS: readonly NavItemConfig[] = [
  NAV_ITEMS[0], // Home (/dashboard)
  NAV_ITEMS[3], // Transactions (/transactions)
];

export const MOBILE_RIGHT_INSIGHTS_TAB: NavItemConfig = NAV_ITEMS[1]; // Insights (/insights)

export interface NavVisibilityContext {
  role?: WorkspaceRole;
  flags?: Partial<Record<FeatureFlagKey, boolean>>;
}

/**
 * Filters navigation items by workspace RBAC permissions and feature flags.
 */
export function getVisibleNavItems(ctx: NavVisibilityContext = {}): NavItemConfig[] {
  const role: WorkspaceRole = ctx.role ?? 'owner';
  const flags = ctx.flags ?? {};

  return NAV_ITEMS.filter((item) => {
    if (item.featureFlag && flags[item.featureFlag] === false) {
      return false;
    }
    if (item.permission && !can(role, item.permission.action, item.permission.resource)) {
      return false;
    }
    return true;
  });
}

/**
 * Groups visible navigation items under NAV_GROUPS while omitting empty groups.
 */
export function getVisibleNavGroups(
  ctx: NavVisibilityContext = {},
): Array<{ group: NavGroupConfig; items: NavItemConfig[] }> {
  const visible = getVisibleNavItems(ctx);
  return NAV_GROUPS.map((group) => ({
    group,
    items: visible.filter((item) => item.group === group.id),
  })).filter((entry) => entry.items.length > 0);
}

/**
 * Checks whether a navigation item matches the current pathname.
 * Sub-views with query parameters only match when navigated directly or fallback when exact path.
 */
export function isNavItemActive(pathname: string, item: NavItemConfig): boolean {
  if (item.href !== item.matchPath) {
    return false;
  }
  if (item.matchPath === ROUTES.DASHBOARD) {
    return pathname === ROUTES.DASHBOARD;
  }
  return pathname === item.matchPath || pathname.startsWith(`${item.matchPath}/`);
}

export function findActiveNavItem(
  pathname: string,
  items: readonly NavItemConfig[] = NAV_ITEMS,
): NavItemConfig | undefined {
  return items.find((item) => isNavItemActive(pathname, item));
}

export interface BreadcrumbSegment {
  label: string;
  href?: string;
}

/**
 * Derives semantic breadcrumb segments from central navigation configuration.
 */
export function findNavBreadcrumbs(pathname: string): BreadcrumbSegment[] {
  const base: BreadcrumbSegment[] = [{ label: 'Workspace', href: ROUTES.DASHBOARD }];
  const active = findActiveNavItem(pathname);
  if (!active || active.matchPath === ROUTES.DASHBOARD) {
    return base;
  }
  const group = NAV_GROUPS.find((g) => g.id === active.group);
  if (group) {
    base.push({ label: group.label });
  }
  base.push({ label: active.label, href: active.href });
  return base;
}
