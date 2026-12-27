import type { ComponentType } from 'react';
import {
  AccountCardSkeleton,
  ArticleSkeleton,
  CalendarSkeleton,
  CardGridSkeleton,
  ChartCardSkeleton,
  ChatSkeleton,
  DashboardSkeleton,
  DataTableSkeleton,
  DetailPageSkeleton,
  FormSkeleton,
  HeroSkeleton,
  ListItemSkeleton,
  SettingsSkeleton,
  StatCardSkeleton,
  TimelineSkeleton,
} from './primitives';
import { Skeleton } from './skeleton';

function PageHeaderSkeleton() {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-2">
        <Skeleton variant="title" className="h-8 w-52" />
        <Skeleton variant="text" className="h-4 w-72 max-w-full" />
      </div>
      <div className="flex items-center gap-2.5">
        <Skeleton variant="button" className="h-11 w-28" />
        <Skeleton variant="button" className="h-11 w-32" />
      </div>
    </div>
  );
}

export function DashboardPageSkeleton() {
  return <DashboardSkeleton />;
}

export function LedgerPageSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>
      <DataTableSkeleton rows={6} columns={5} />
    </div>
  );
}

export function AccountsPageSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <AccountCardSkeleton />
        <AccountCardSkeleton />
        <AccountCardSkeleton />
        <AccountCardSkeleton />
        <AccountCardSkeleton />
        <AccountCardSkeleton />
      </div>
    </div>
  );
}

export function CardsPageSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>
      <CardGridSkeleton count={6} columns={3} />
    </div>
  );
}

export function AnalyticsPageSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCardSkeleton variant="line" />
        <ChartCardSkeleton variant="donut" />
      </div>
      <DataTableSkeleton rows={5} columns={5} />
    </div>
  );
}

export function CalendarPageSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <CalendarSkeleton />
    </div>
  );
}

export function AdvisorPageSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <ChatSkeleton />
    </div>
  );
}

export function SettingsPageSkeleton() {
  return <SettingsSkeleton />;
}

export function TimelinePageSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <TimelineSkeleton items={6} />
    </div>
  );
}

export function DetailRouteSkeleton() {
  return <DetailPageSkeleton />;
}

export function AuthPageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-md space-y-5 py-8">
      <div className="space-y-2 text-center">
        <Skeleton variant="title" className="mx-auto h-7 w-44" />
        <Skeleton variant="text" className="mx-auto h-4 w-64 max-w-full" />
      </div>
      <FormSkeleton fields={3} />
    </div>
  );
}

export function PublicHeroPageSkeleton() {
  return (
    <div className="space-y-12 pb-16">
      <HeroSkeleton />
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <CardGridSkeleton count={6} columns={3} />
      </div>
    </div>
  );
}

export function PublicListPageSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-14 sm:px-6">
      <div className="max-w-2xl space-y-3">
        <Skeleton variant="badge" className="h-6 w-28" />
        <Skeleton variant="title" className="h-10 w-80 max-w-full" />
        <Skeleton variant="text" lines={2} />
      </div>
      <CardGridSkeleton count={6} columns={3} />
    </div>
  );
}

export function PublicArticlePageSkeleton() {
  return <ArticleSkeleton />;
}

export function PublicFormPageSkeleton() {
  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-14 sm:px-6">
      <div className="space-y-3">
        <Skeleton variant="badge" className="h-6 w-28" />
        <Skeleton variant="title" className="h-10 w-72 max-w-full" />
        <Skeleton variant="text" lines={2} />
      </div>
      <FormSkeleton fields={5} />
    </div>
  );
}

export function HelpPageSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <Skeleton variant="rect" className="h-12 w-full rounded-xl" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="glass-panel space-y-2 rounded-2xl p-5">
          <ListItemSkeleton />
          <ListItemSkeleton />
          <ListItemSkeleton />
          <ListItemSkeleton />
        </div>
        <div className="lg:col-span-2">
          <ArticleSkeleton className="max-w-none px-0 py-0" />
        </div>
      </div>
    </div>
  );
}

export function FormPageSkeleton() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeaderSkeleton />
      <FormSkeleton fields={5} />
    </div>
  );
}

export function InsightsBuilderPageSkeleton() {
  return (
    <div className="space-y-5">
      <PageHeaderSkeleton />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-3 xl:col-span-3">
          <FormSkeleton fields={4} />
        </div>
        <div className="space-y-3 xl:col-span-4">
          <FormSkeleton fields={5} />
        </div>
        <div className="xl:col-span-5">
          <ChartCardSkeleton variant="bar" />
        </div>
      </div>
    </div>
  );
}

/**
 * Central skeleton registry mapping every route archetype to a zero-CLS page skeleton.
 * Route loading.tsx files import their matching entry directly in a single line.
 */
export const skeletonRegistry = {
  // App routes
  dashboard: DashboardPageSkeleton,
  income: LedgerPageSkeleton,
  expenses: LedgerPageSkeleton,
  accounts: AccountsPageSkeleton,
  categories: CardsPageSkeleton,
  budgets: CardsPageSkeleton,
  bills: LedgerPageSkeleton,
  calendar: CalendarPageSkeleton,
  loans: LedgerPageSkeleton,
  investments: AnalyticsPageSkeleton,
  netWorth: AnalyticsPageSkeleton,
  groups: CardsPageSkeleton,
  groupDetail: DetailRouteSkeleton,
  reports: AnalyticsPageSkeleton,
  insights: CardsPageSkeleton,
  insightsBuilder: InsightsBuilderPageSkeleton,
  advisor: AdvisorPageSkeleton,
  importExport: FormPageSkeleton,
  documents: CardsPageSkeleton,
  notifications: TimelinePageSkeleton,
  activity: TimelinePageSkeleton,
  trash: LedgerPageSkeleton,
  settings: SettingsPageSkeleton,
  help: HelpPageSkeleton,
  onboarding: FormPageSkeleton,
  quickAdd: FormPageSkeleton,
  admin: AnalyticsPageSkeleton,

  // Auth routes
  auth: AuthPageSkeleton,

  // Public & utility routes
  publicHero: PublicHeroPageSkeleton,
  publicList: PublicListPageSkeleton,
  publicArticle: PublicArticlePageSkeleton,
  publicForm: PublicFormPageSkeleton,
  offline: PublicFormPageSkeleton,
} as const satisfies Record<string, ComponentType>;

export type SkeletonRegistryKey = keyof typeof skeletonRegistry;

export function getPageSkeleton(key: SkeletonRegistryKey): ComponentType {
  return skeletonRegistry[key];
}
