'use client';

import { Mail, RefreshCw, Users } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCardSkeleton, TableSkeleton } from '@/components/skeletons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAdminOverviewQuery } from '@/modules/marketing/hooks';

export function AdminConsole() {
  const { data, isLoading, isError, error, refetch, isFetching } = useAdminOverviewQuery();

  return (
    <div className="space-y-8">
      <PageHeader
        title="Platform Administration"
        subtitle="Role-guarded operational overview of users, newsletter subscribers, and contact inquiries."
        actions={
          <Button
            variant="secondary"
            size="sm"
            loading={isFetching}
            leftIcon={<RefreshCw className="h-4 w-4" />}
            onClick={() => void refetch()}
          >
            Refresh
          </Button>
        }
      />

      {isLoading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
          <TableSkeleton rows={5} />
        </div>
      ) : isError || !data ? (
        <ErrorState
          title="Could not load admin metrics"
          message={error?.message ?? 'Ensure MongoDB is connected and your account has admin privileges.'}
          onRetry={() => void refetch()}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card variant="glass" padding="md">
              <p className="text-xs text-fg-muted">Total Users</p>
              <p className="text-2xl font-semibold text-fg tabular-nums mt-1">
                {data.stats.totalUsers}
              </p>
              <p className="text-xs text-fg-secondary mt-1 tabular-nums">
                {data.stats.verifiedUsers} email verified
              </p>
            </Card>
            <Card variant="glass" padding="md">
              <p className="text-xs text-fg-muted">Active Subscribers</p>
              <p className="text-2xl font-semibold text-gain tabular-nums mt-1">
                {data.stats.activeSubscribers}
              </p>
              <p className="text-xs text-fg-secondary mt-1 tabular-nums">
                {data.stats.pendingSubscribers} pending opt-in
              </p>
            </Card>
            <Card variant="glass" padding="md">
              <p className="text-xs text-fg-muted">Contact Inquiries</p>
              <p className="text-2xl font-semibold text-fg tabular-nums mt-1">
                {data.stats.contactMessagesTotal}
              </p>
              <p className="text-xs text-accent mt-1 tabular-nums">
                {data.stats.unreadContactMessages} new unread
              </p>
            </Card>
            <Card variant="glass" padding="md">
              <p className="text-xs text-fg-muted">Role Guard</p>
              <p className="text-2xl font-semibold text-fg mt-1">Active</p>
              <p className="text-xs text-fg-secondary mt-1">Edge + Server + API enforced</p>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card variant="glass" padding="md" className="space-y-4">
              <div className="flex items-center justify-between border-b border-line pb-3">
                <h2 className="text-sm font-semibold text-fg flex items-center gap-2">
                  <Mail className="h-4 w-4 text-accent" aria-hidden="true" />
                  Recent Contact Messages
                </h2>
                <span className="text-xs text-fg-muted tabular-nums">
                  {data.recentContacts.length} shown
                </span>
              </div>

              {data.recentContacts.length === 0 ? (
                <EmptyState
                  illustration="emailEnvelope"
                  illustrationTone="info"
                  title="No contact inquiries yet"
                  description="Submissions from /contact will appear here."
                />
              ) : (
                <ul className="divide-y divide-line">
                  {data.recentContacts.map((item) => (
                    <li key={item.id} className="py-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-fg truncate">{item.subject}</p>
                        <Badge variant={item.status === 'new' ? 'warning' : 'gain'}>
                          {item.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-fg-muted truncate">
                        {item.name} · {item.email}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card variant="glass" padding="md" className="space-y-4">
              <div className="flex items-center justify-between border-b border-line pb-3">
                <h2 className="text-sm font-semibold text-fg flex items-center gap-2">
                  <Users className="h-4 w-4 text-accent" aria-hidden="true" />
                  Recent Newsletter Subscribers
                </h2>
                <span className="text-xs text-fg-muted tabular-nums">
                  {data.recentSubscribers.length} shown
                </span>
              </div>

              {data.recentSubscribers.length === 0 ? (
                <EmptyState
                  illustration="notifications"
                  illustrationTone="accent"
                  title="No newsletter subscribers yet"
                  description="Double opt-in subscribers from the footer and landing page appear here."
                />
              ) : (
                <ul className="divide-y divide-line">
                  {data.recentSubscribers.map((item) => (
                    <li
                      key={item.id}
                      className="py-3 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-fg truncate">{item.email}</p>
                        <p className="text-xs text-fg-muted">Source: {item.source}</p>
                      </div>
                      <Badge
                        variant={
                          item.status === 'active'
                            ? 'gain'
                            : item.status === 'pending'
                              ? 'warning'
                              : 'neutral'
                        }
                      >
                        {item.status}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
