'use client';

import { ArrowLeftRight, Landmark, Plus, Search, ShieldAlert, TrendingUp, Wallet } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/common/stat-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Tabs, type TabItem } from '@/components/ui/tabs';
import { ACCOUNT_TYPE_OPTIONS, type AccountType } from '@/constants/accounts';
import { stagger } from '@/lib/motion';
import { AccountCard } from '@/modules/accounts/components/account-card';
import { AccountFormModal } from '@/modules/accounts/components/account-form-modal';
import { AccountsPageSkeleton } from '@/modules/accounts/components/accounts-skeleton';
import { AdjustBalanceModal } from '@/modules/accounts/components/adjust-balance-modal';
import { TransferModal } from '@/modules/accounts/components/transfer-modal';
import {
  useAccountsQuery,
  useDeleteAccountMutation,
  useReorderAccountsMutation,
  useUpdateAccountMutation,
} from '@/modules/accounts/hooks';
import type { AccountDTO } from '@/modules/accounts/schema';
import { useCurrency } from '@/providers/currency-provider';

const TYPE_TABS: readonly TabItem[] = [
  { id: 'all', label: 'All' },
  ...ACCOUNT_TYPE_OPTIONS.map((opt) => ({
    id: opt.type,
    label: opt.label,
  })),
];

export function AccountsWorkspace() {
  const { currency } = useCurrency();
  const prefersReducedMotion = useReducedMotion();

  const [typeFilter, setTypeFilter] = useState<'all' | AccountType>('all');
  const [search, setSearch] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountDTO | null>(null);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferDefaultFromId, setTransferDefaultFromId] = useState<string | undefined>(undefined);
  const [adjustingAccount, setAdjustingAccount] = useState<AccountDTO | null>(null);
  const [deletingAccount, setDeletingAccount] = useState<AccountDTO | null>(null);

  const accountsQuery = useAccountsQuery({ includeArchived });
  const updateMutation = useUpdateAccountMutation();
  const deleteMutation = useDeleteAccountMutation();
  const reorderMutation = useReorderAccountsMutation();

  const allAccounts = useMemo(
    () => accountsQuery.data?.accounts ?? [],
    [accountsQuery.data?.accounts],
  );
  const activeAccounts = useMemo(
    () => allAccounts.filter((acc) => !acc.isArchived),
    [allAccounts],
  );

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allAccounts.filter((acc) => {
      if (typeFilter !== 'all' && acc.type !== typeFilter) return false;
      if (!q) return true;
      return (
        acc.name.toLowerCase().includes(q) ||
        (acc.bankName?.toLowerCase().includes(q) ?? false) ||
        (acc.last4?.includes(q) ?? false)
      );
    });
  }, [allAccounts, typeFilter, search]);

  const canDragReorder =
    typeFilter === 'all' && search.trim() === '' && !includeArchived && filteredAccounts.length > 1;

  const handleOpenCreate = () => {
    setEditingAccount(null);
    setFormModalOpen(true);
  };

  const handleOpenEdit = (account: AccountDTO) => {
    setEditingAccount(account);
    setFormModalOpen(true);
  };

  const handleOpenTransfer = (fromAccount?: AccountDTO) => {
    setTransferDefaultFromId(fromAccount?.id);
    setTransferModalOpen(true);
  };

  const handleToggleArchive = async (account: AccountDTO) => {
    await updateMutation.mutateAsync({
      id: account.id,
      input: { isArchived: !account.isArchived },
    });
  };

  const handleConfirmDelete = async () => {
    if (!deletingAccount) return;
    await deleteMutation.mutateAsync({ id: deletingAccount.id, name: deletingAccount.name });
    setDeletingAccount(null);
  };

  const handleDropOnAccount = (targetId: string) => {
    if (!canDragReorder || !draggingId || draggingId === targetId) {
      setDraggingId(null);
      setDragOverId(null);
      return;
    }

    const ordered = [...filteredAccounts];
    const fromIndex = ordered.findIndex((acc) => acc.id === draggingId);
    const toIndex = ordered.findIndex((acc) => acc.id === targetId);
    if (fromIndex < 0 || toIndex < 0) {
      setDraggingId(null);
      setDragOverId(null);
      return;
    }

    const [moved] = ordered.splice(fromIndex, 1);
    ordered.splice(toIndex, 0, moved);

    setDraggingId(null);
    setDragOverId(null);

    reorderMutation.mutate(ordered.map((acc) => acc.id));
  };

  if (accountsQuery.isLoading) {
    return <AccountsPageSkeleton />;
  }

  if (accountsQuery.isError || !accountsQuery.data) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Accounts"
          description="Track bank accounts, savings, wallets, cash, and credit cards in one place."
        />
        <ErrorState
          message={accountsQuery.error?.message ?? 'Could not load your accounts.'}
          onRetry={() => accountsQuery.refetch()}
        />
      </div>
    );
  }

  const { summary } = accountsQuery.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Accounts"
        description="Manage bank accounts, wallets, cash, and credit cards. Drag cards to reorder."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              onClick={() => handleOpenTransfer()}
              disabled={activeAccounts.length < 2}
              leftIcon={<ArrowLeftRight className="h-4 w-4" />}
            >
              Quick Transfer
            </Button>
            <Button onClick={handleOpenCreate} leftIcon={<Plus className="h-4 w-4" />}>
              Add Account
            </Button>
          </div>
        }
      />

      {/* Net Worth Summary Header */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Total Net Worth"
          value={summary.netWorthMinor}
          format="currency"
          currency={currency}
          subtitle={`${summary.activeAccountsCount} active accounts`}
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <StatCard
          label="Total Assets"
          value={summary.totalAssetsMinor}
          format="currency"
          currency={currency}
          subtitle="Bank, savings, wallets & cash"
          icon={<Landmark className="h-4 w-4" />}
        />
        <StatCard
          label="Total Liabilities"
          value={summary.totalLiabilitiesMinor}
          format="currency"
          currency={currency}
          subtitle={
            summary.totalCreditLimitMinor > 0
              ? `${summary.creditUtilizationPercent}% credit utilization`
              : 'Credit cards & owed balances'
          }
          icon={<ShieldAlert className="h-4 w-4" />}
        />
        <StatCard
          label="Available Credit"
          value={Math.max(0, summary.totalCreditLimitMinor - summary.totalCreditUsedMinor)}
          format="currency"
          currency={currency}
          subtitle={
            summary.totalCreditLimitMinor > 0
              ? 'Across active credit cards'
              : 'Add a credit card to track limit'
          }
          icon={<Wallet className="h-4 w-4" />}
        />
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <Tabs
          items={TYPE_TABS}
          activeId={typeFilter}
          onChange={(id) => setTypeFilter(id as 'all' | AccountType)}
        />

        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full sm:w-64">
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, bank, or last 4..."
              leftSlot={<Search className="h-4 w-4" />}
            />
          </div>
          <Switch
            checked={includeArchived}
            onCheckedChange={setIncludeArchived}
            label="Show archived"
          />
        </div>
      </div>

      {/* Account Cards Grid */}
      {filteredAccounts.length === 0 ? (
        <EmptyState
          illustration={allAccounts.length === 0 ? 'bank' : 'searchNotFound'}
          illustrationTone={allAccounts.length === 0 ? 'info' : 'accent'}
          title={allAccounts.length === 0 ? 'No accounts yet' : 'No matching accounts'}
          description={
            allAccounts.length === 0
              ? 'Create your first bank account, cash wallet, or credit card to start tracking net worth.'
              : 'Try clearing your search query or switching to a different account type tab.'
          }
          actionLabel={allAccounts.length === 0 ? 'Add Account' : 'Reset Filters'}
          onAction={
            allAccounts.length === 0
              ? handleOpenCreate
              : () => {
                  setTypeFilter('all');
                  setSearch('');
                }
          }
        />
      ) : (
        <motion.div
          variants={prefersReducedMotion ? undefined : stagger}
          initial={prefersReducedMotion ? false : 'hidden'}
          animate={prefersReducedMotion ? undefined : 'visible'}
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          {filteredAccounts.map((account) => (
            <AccountCard
              key={account.id}
              account={account}
              draggable={canDragReorder}
              isDragging={draggingId === account.id}
              isDropTarget={dragOverId === account.id && draggingId !== account.id}
              onDragStart={() => setDraggingId(account.id)}
              onDragOver={(event) => {
                if (!canDragReorder) return;
                event.preventDefault();
                setDragOverId(account.id);
              }}
              onDragEnd={() => {
                setDraggingId(null);
                setDragOverId(null);
              }}
              onDrop={() => handleDropOnAccount(account.id)}
              onEdit={handleOpenEdit}
              onAdjust={(acc) => setAdjustingAccount(acc)}
              onTransfer={handleOpenTransfer}
              onToggleArchive={handleToggleArchive}
              onDelete={(acc) => setDeletingAccount(acc)}
            />
          ))}
        </motion.div>
      )}

      {/* Modals */}
      <AccountFormModal
        open={formModalOpen}
        onClose={() => {
          setFormModalOpen(false);
          setEditingAccount(null);
        }}
        editingAccount={editingAccount}
      />

      <TransferModal
        open={transferModalOpen}
        onClose={() => {
          setTransferModalOpen(false);
          setTransferDefaultFromId(undefined);
        }}
        accounts={activeAccounts}
        presetFromAccountId={transferDefaultFromId ?? null}
      />

      <AdjustBalanceModal
        open={Boolean(adjustingAccount)}
        onClose={() => setAdjustingAccount(null)}
        account={adjustingAccount}
      />

      <ConfirmDialog
        open={Boolean(deletingAccount)}
        onClose={() => setDeletingAccount(null)}
        onConfirm={handleConfirmDelete}
        title={deletingAccount ? `Delete ${deletingAccount.name}?` : 'Delete account?'}
        description="If this account already has linked transactions or transfers, it will be safely archived instead of deleted so your financial history remains intact."
        confirmLabel="Confirm"
        variant="danger"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
