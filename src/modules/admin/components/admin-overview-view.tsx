'use client';

import {
  Database,
  HardDrive,
  Inbox,
  RefreshCw,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ChartCard } from '@/components/common/chart-card';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { StorageUsageCard } from '@/components/media';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChartSkeleton, StatCardSkeleton } from '@/components/ui/skeleton';
import { ROUTES } from '@/constants/routes';
import { formatBytesHuman } from '@/modules/admin/calculations';
import { useAdminOverviewQuery } from '@/modules/admin/hooks';
import { AdminPublicMediaCard } from './admin-media-card';

const DailySignupsChart = dynamic(
  () => import('./admin-overview-charts').then((m) => m.DailySignupsChart),
  { ssr: false, loading: () => <ChartSkeleton heightClass="h-64" /> },
);

const RecordsByModuleChart = dynamic(
  () => import('./admin-overview-charts').then((m) => m.RecordsByModuleChart),
  { ssr: false, loading: () => <ChartSkeleton heightClass="h-64" /> },
);

export function AdminOverviewView() {
  const { data, isLoading, isError, error, refetch, isFetching } = useAdminOverviewQuery();

  if (isError) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Platform Overview"
          description="Aggregate workspace health, user growth, and storage consumption."
        />
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load admin overview.'}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Overview"
        description="Aggregate user growth, module counts, and vault storage without exposing private user ledgers."
        actions={
          <Button
            variant="secondary"
            size="sm"
            loading={isFetching}
            onClick={() => void refetch()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh
          </Button>
        }
      />

      {isLoading || !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              label="Total Users"
              value={data.stats.totalUsers}
              format="number"
              subtitle={`${data.stats.disabledUsers} disabled · ${data.stats.activeSubscribers} newsletter`}
              icon={<Users className="h-4 w-4" />}
            />
            <StatCard
              label="Active Users (7d)"
              value={data.stats.activeUsers7d}
              format="number"
              subtitle="Unique users with sign-in activity"
              icon={<UserCheck className="h-4 w-4" />}
            />
            <StatCard
              label="New Signups (7d)"
              value={data.stats.newUsers7d}
              format="number"
              subtitle={`${data.stats.newUsersToday} joined today`}
              icon={<UserPlus className="h-4 w-4" />}
            />
            <StatCard
              label="Total Module Records"
              value={data.stats.totalRecords}
              format="number"
              subtitle={`Storage: ${formatBytesHuman(data.stats.storageBytes)} (${data.stats.storageDocumentCount} files)`}
              icon={<Database className="h-4 w-4" />}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ChartCard
              title="New Users per Day"
              description="Daily account registrations over the last 14 days"
              heightClass="h-64"
              isEmpty={data.dailySignups.every((d) => d.count === 0)}
              emptyMessage="No new user signups recorded in the past 14 days."
            >
              <DailySignupsChart data={data.dailySignups} />
            </ChartCard>

            <ChartCard
              title="Records per Module"
              description="Aggregate non-deleted documents across FinFlow modules"
              heightClass="h-64"
              isEmpty={data.recordsByModule.every((m) => m.count === 0)}
              emptyMessage="No module records found yet."
            >
              <RecordsByModuleChart data={data.recordsByModule} />
            </ChartCard>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card variant="glass" padding="md" className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-fg-muted">
                <span>Vault Storage Footprint</span>
                <HardDrive className="h-4 w-4 text-accent" aria-hidden="true" />
              </div>
              <p className="text-xl font-semibold text-fg tabular-nums">
                {formatBytesHuman(data.stats.storageBytes)}
              </p>
              <p className="text-xs text-fg-muted">
                Across {data.stats.storageDocumentCount.toLocaleString('en-IN')} uploaded documents
              </p>
            </Card>

            <Card variant="glass" padding="md" className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-fg-muted">
                <span>Open Support &amp; Feedback</span>
                <Inbox className="h-4 w-4 text-accent" aria-hidden="true" />
              </div>
              <p className="text-xl font-semibold text-fg tabular-nums">
                {data.stats.openInboxCount}
              </p>
              <Link href={ROUTES.ADMIN_INBOX} className="inline-block text-xs font-medium text-accent hover:underline">
                Open Admin Inbox
              </Link>
            </Card>

            <Card variant="glass" padding="md" className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-fg-muted">
                <span>Runtime Feature Flags</span>
                <Link href={ROUTES.ADMIN_FLAGS} className="text-accent font-medium hover:underline">
                  Manage
                </Link>
              </div>
              <p className="text-sm font-medium text-fg">
                Signups: {data.featureFlags.signupsOpen ? 'Open' : 'Paused'} · AI:{' '}
                {data.featureFlags.aiEnabled ? 'On' : 'Off'}
              </p>
              <p className="text-xs text-fg-muted">
                Pricing page: {data.featureFlags.showPricingPage ? 'Visible' : 'Hidden'} · Maintenance:{' '}
                {data.featureFlags.maintenanceMode ? 'Active' : 'Off'}
              </p>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <StorageUsageCard
              usage={data.mediaUsage}
              title="Media &amp; Cloudinary Storage Quota"
              description="Platform storage utilization with automatic 80% threshold alert."
            />
            <AdminPublicMediaCard />
          </div>
        </>
      )}
    </div>
  );
}
