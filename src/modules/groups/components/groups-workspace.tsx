'use client';

import { motion } from 'motion/react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Plus,
  Scale,
  Search,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton, StatCardSkeleton } from '@/components/ui/skeleton';
import { DEFAULT_CURRENCY } from '@/constants/currencies';
import { ROUTES } from '@/constants/routes';
import { useDebounce } from '@/hooks/use-debounce';
import { formatMoney } from '@/lib/money';
import { stagger, staggerItem } from '@/lib/motion';
import { GroupFormModal } from '@/modules/groups/components/group-form-modal';
import { GroupIcon, MemberAvatarStack } from '@/modules/groups/components/group-icon';
import {
  useAcceptGroupInviteMutation,
  useCreateGroupMutation,
  useGroupsQuery,
} from '@/modules/groups/hooks';

export function GroupsWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const inviteToken = searchParams.get('invite');

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [createOpen, setCreateOpen] = useState(false);

  const groupsQuery = useGroupsQuery(debouncedSearch);
  const createMutation = useCreateGroupMutation();
  const acceptInviteMutation = useAcceptGroupInviteMutation();

  const handleAcceptInvite = async () => {
    if (!inviteToken) return;
    const result = await acceptInviteMutation.mutateAsync({ token: inviteToken });
    router.replace(`${ROUTES.GROUPS}/${result.groupId}`);
  };

  const data = groupsQuery.data;
  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Group Expenses"
        description="Split shared trips, rent, and dinners cleanly with automatic debt simplification and one-click settlements."
        actions={
          <Button
            type="button"
            onClick={() => setCreateOpen(true)}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            New Group
          </Button>
        }
      />

      {/* Email Invite Banner */}
      {inviteToken ? (
        <div className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-accent/40">
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-fg">You have a pending group invitation</p>
            <p className="text-xs text-fg-muted">
              Accept to join the group and sync your balances with your FinFlow account.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            loading={acceptInviteMutation.isPending}
            onClick={() => void handleAcceptInvite()}
            leftIcon={<CheckCircle2 className="h-4 w-4" />}
          >
            Accept Invitation
          </Button>
        </div>
      ) : null}

      {/* Top KPI Strip */}
      {groupsQuery.isPending && !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label="Owed to You"
            value={summary?.owedToYouMinor ?? 0}
            format="currency"
            currency={DEFAULT_CURRENCY}
            subtitle="Total receivable across groups"
            icon={<ArrowDownLeft className="h-4 w-4 text-gain" />}
          />
          <StatCard
            label="You Owe"
            value={summary?.youOweMinor ?? 0}
            format="currency"
            currency={DEFAULT_CURRENCY}
            subtitle="Total payable across groups"
            icon={<ArrowUpRight className="h-4 w-4 text-loss" />}
          />
          <StatCard
            label="Net Split Position"
            value={summary?.netBalanceMinor ?? 0}
            format="currency"
            currency={DEFAULT_CURRENCY}
            subtitle={
              (summary?.netBalanceMinor ?? 0) >= 0 ? 'Overall net creditor' : 'Overall net debtor'
            }
            icon={<Scale className="h-4 w-4 text-accent" />}
          />
          <StatCard
            label="Active Groups"
            value={summary?.groupCount ?? 0}
            format="number"
            subtitle={`${summary?.unsettledCount ?? 0} group(s) with open balances`}
            icon={<Users className="h-4 w-4 text-accent" />}
          />
        </div>
      )}

      {/* Search Bar */}
      <div className="max-w-sm">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search groups..."
          leftSlot={<Search className="h-4 w-4" />}
          aria-label="Search expense groups"
        />
      </div>

      {/* Group Cards Grid */}
      {groupsQuery.isPending && !data ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Skeleton key={idx} className="h-44 rounded-2xl" />
          ))}
        </div>
      ) : groupsQuery.isError ? (
        <ErrorState
          title="Could not load your groups"
          message={
            groupsQuery.error instanceof Error
              ? groupsQuery.error.message
              : 'Please try again.'
          }
          onRetry={() => void groupsQuery.refetch()}
        />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          illustration={debouncedSearch ? 'searchNotFound' : 'groupSplit'}
          illustrationTone="info"
          title={debouncedSearch ? 'No matching groups found' : 'No expense groups yet'}
          description={
            debouncedSearch
              ? 'Try another group name or create a new group.'
              : 'Create a group for trips, flatmates, or dinners to split expenses and simplify settlements.'
          }
          actionLabel="Create First Group"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <motion.div
          variants={stagger}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          {data.items.map((group) => {
            const isSettled = group.myNetBalanceMinor === 0;
            const isOwedToMe = group.myNetBalanceMinor > 0;

            return (
              <motion.div key={group.id} variants={staggerItem}>
                <Link
                  href={`${ROUTES.GROUPS}/${group.id}`}
                  className="glass-panel rounded-2xl p-5 flex flex-col justify-between gap-5 h-full hover:border-accent/50 transition-all group block"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="h-11 w-11 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${group.color}20`,
                          color: group.color,
                        }}
                      >
                        <GroupIcon icon={group.icon} className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-base font-semibold text-fg truncate group-hover:text-accent transition-colors">
                          {group.name}
                        </h2>
                        <p className="text-xs text-fg-muted mt-0.5 tabular-nums">
                          {group.members.length} members · {group.expenseCount} expense(s) ·{' '}
                          {formatMoney(group.totalSpentMinor, {
                            currency: group.currency,
                            hideDecimals: true,
                          })}
                        </p>
                      </div>
                    </div>

                    <ArrowRight
                      className="h-4 w-4 text-fg-muted group-hover:text-accent group-hover:translate-x-0.5 transition-all shrink-0 mt-1"
                      aria-hidden="true"
                    />
                  </div>

                  <div className="flex items-end justify-between gap-3 pt-3 border-t border-line/70">
                    <MemberAvatarStack members={group.members} maxVisible={5} />

                    <div className="text-right tabular-nums">
                      {isSettled ? (
                        <span className="text-xs font-medium text-fg-muted">Settled up</span>
                      ) : (
                        <>
                          <p className="text-[11px] text-fg-muted">
                            {isOwedToMe ? 'You are owed' : 'You owe'}
                          </p>
                          <AmountText
                            amountMinor={Math.abs(group.myNetBalanceMinor)}
                            currency={group.currency}
                            kind={isOwedToMe ? 'income' : 'expense'}
                            className="text-sm font-semibold"
                          />
                        </>
                      )}
                    </div>
                  </div>
                </Link>
              </motion.div>
            );
          })}
        </motion.div>
      )}

      <GroupFormModal
        key={createOpen ? 'create-open' : 'create-closed'}
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        submitting={createMutation.isPending}
        onSubmit={async (payload) => {
          const created = await createMutation.mutateAsync(payload);
          setCreateOpen(false);
          router.push(`${ROUTES.GROUPS}/${created.id}`);
        }}
      />
    </div>
  );
}
