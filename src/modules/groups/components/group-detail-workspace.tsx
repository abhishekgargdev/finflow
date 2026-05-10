'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  CheckCircle2,
  CopyPlus,
  HandCoins,
  History,
  Pencil,
  Plus,
  Receipt,
  Settings2,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useState } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  GROUP_SETTLEMENT_METHOD_LABELS,
  GROUP_SPLIT_TYPE_LABELS,
} from '@/constants/groups';
import { ROUTES } from '@/constants/routes';
import { formatDate, formatDateTime } from '@/lib/date';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import { BalanceBars } from '@/modules/groups/components/balance-bars';
import { GroupFormModal } from '@/modules/groups/components/group-form-modal';
import { GroupIcon, MemberAvatarStack } from '@/modules/groups/components/group-icon';
import { MemberInviteModal } from '@/modules/groups/components/member-invite-modal';
import { SettleModal } from '@/modules/groups/components/settle-modal';
import { SplitEditorModal } from '@/modules/groups/components/split-editor-modal';
import { WhoOwesWhoGraph } from '@/modules/groups/components/who-owes-who-graph';
import {
  useAddGroupMemberMutation,
  useCreateGroupExpenseMutation,
  useDeleteGroupExpenseMutation,
  useDeleteGroupMutation,
  useGroupDetailQuery,
  useMirrorGroupExpenseMutation,
  useRecordSettlementMutation,
  useRemoveGroupMemberMutation,
  useSendReminderMutation,
  useUpdateGroupExpenseMutation,
  useUpdateGroupMutation,
} from '@/modules/groups/hooks';
import type { GroupExpenseDTO, SimplifiedDebtDTO } from '@/modules/groups/schema';

type DetailTab = 'balances' | 'expenses' | 'settlements' | 'activity';

export function GroupDetailWorkspace({ groupId }: { groupId: string }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<DetailTab>('balances');
  const [editGroupOpen, setEditGroupOpen] = useState(false);
  const [deleteGroupOpen, setDeleteGroupOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [splitModalOpen, setSplitModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<GroupExpenseDTO | null>(null);
  const [deletingExpense, setDeletingExpense] = useState<GroupExpenseDTO | null>(null);
  const [settleOpen, setSettleOpen] = useState(false);
  const [settlePrefill, setSettlePrefill] = useState<SimplifiedDebtDTO | null>(null);

  const detailQuery = useGroupDetailQuery(groupId);
  const updateGroupMutation = useUpdateGroupMutation(groupId);
  const deleteGroupMutation = useDeleteGroupMutation();
  const addMemberMutation = useAddGroupMemberMutation(groupId);
  const removeMemberMutation = useRemoveGroupMemberMutation(groupId);
  const createExpenseMutation = useCreateGroupExpenseMutation(groupId);
  const updateExpenseMutation = useUpdateGroupExpenseMutation(groupId);
  const deleteExpenseMutation = useDeleteGroupExpenseMutation(groupId);
  const mirrorMutation = useMirrorGroupExpenseMutation(groupId);
  const settleMutation = useRecordSettlementMutation(groupId);
  const remindMutation = useSendReminderMutation(groupId);

  if (detailQuery.isPending && !detailQuery.data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 rounded-2xl" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Skeleton className="lg:col-span-7 h-80 rounded-2xl" />
          <Skeleton className="lg:col-span-5 h-80 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <ErrorState
        title="Could not load group details"
        message={
          detailQuery.error instanceof Error
            ? detailQuery.error.message
            : 'This group may have been deleted or you do not have access.'
        }
        onRetry={() => void detailQuery.refetch()}
      />
    );
  }

  const { group, balances, expenses, settlements, activities } = detailQuery.data;
  const memberNameMap = new Map(group.members.map((m) => [m.memberId, m.name]));

  const openSettleFor = (debt?: SimplifiedDebtDTO) => {
    setSettlePrefill(debt ?? null);
    setSettleOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-4">
        <Link
          href={ROUTES.GROUPS}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-muted hover:text-fg transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Groups
        </Link>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <span
              className="h-12 w-12 rounded-2xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: `${group.color}22`, color: group.color }}
            >
              <GroupIcon icon={group.icon} className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-fg truncate">
                {group.name}
              </h1>
              <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-fg-muted tabular-nums">
                <span>
                  Total spent:{' '}
                  <strong className="text-fg font-semibold">
                    {formatMoney(balances.totalSpentMinor, { currency: group.currency })}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>{group.members.length} members</span>
                <span aria-hidden="true">·</span>
                <span>{balances.unsettledCount} simplified transfer(s)</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <MemberAvatarStack members={group.members} maxVisible={5} size="md" />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setMembersOpen(true)}
              leftIcon={<UserPlus className="h-3.5 w-3.5" />}
            >
              Members
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => openSettleFor()}
              leftIcon={<HandCoins className="h-3.5 w-3.5" />}
            >
              Settle Up
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditingExpense(null);
                setSplitModalOpen(true);
              }}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Add Expense
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setEditGroupOpen(true)}
              aria-label="Edit group settings"
            >
              <Settings2 className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setDeleteGroupOpen(true)}
              aria-label="Delete group"
              className="text-fg-muted hover:text-loss"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Group sections"
        className="inline-flex items-center gap-1 rounded-xl bg-surface-subtle p-1 border border-line overflow-x-auto max-w-full"
      >
        {(
          [
            { id: 'balances', label: 'Balances & Graph' },
            { id: 'expenses', label: `Expenses (${expenses.length})` },
            { id: 'settlements', label: `Settlements (${settlements.length})` },
            { id: 'activity', label: `Activity (${activities.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'min-h-[38px] px-3.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer',
              activeTab === tab.id
                ? 'bg-surface text-fg shadow-xs border border-line'
                : 'text-fg-muted hover:text-fg',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Balances, Who-Owes-Who Graph & Simplified Settlements */}
      {activeTab === 'balances' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-7 glass-panel rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-fg">Who Owes Who</h2>
              <p className="text-xs text-fg-muted mt-0.5">
                Minimum-transfer debt graph after simplifying overlapping balances
              </p>
            </div>
            <WhoOwesWhoGraph
              members={balances.members}
              debts={balances.simplifiedDebts}
              currency={group.currency}
              onSelectDebt={openSettleFor}
            />
          </section>

          <section className="lg:col-span-5 glass-panel rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-fg">Member Net Balances</h2>
              <p className="text-xs text-fg-muted mt-0.5">
                Green gets back money · Red owes the group
              </p>
            </div>
            <BalanceBars members={balances.members} currency={group.currency} />
          </section>

          <section className="lg:col-span-12 glass-panel rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-fg">Simplified Settlement Plan</h2>
                <p className="text-xs text-fg-muted mt-0.5">
                  Record full or partial settlements or send a friendly Nodemailer reminder
                </p>
              </div>
            </div>

            {balances.simplifiedDebts.length === 0 ? (
              <EmptyState
                illustration="successCheck"
                illustrationTone="gain"
                title="All balances are clear"
                description="Add a shared expense to calculate simplified transfers automatically."
                className="py-8"
              />
            ) : (
              <ul className="divide-y divide-line/60">
                {balances.simplifiedDebts.map((debt) => (
                  <li
                    key={`${debt.fromMemberId}-${debt.toMemberId}`}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2 text-sm min-w-0">
                      <span className="font-semibold text-fg truncate">{debt.fromName}</span>
                      <ArrowRight className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
                      <span className="font-semibold text-fg truncate">{debt.toName}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <AmountText
                        amountMinor={debt.amountMinor}
                        currency={group.currency}
                        kind="neutral"
                        className="text-sm font-semibold mr-1"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => openSettleFor(debt)}
                        leftIcon={<HandCoins className="h-3.5 w-3.5" />}
                      >
                        Settle
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={!debt.fromEmail || remindMutation.isPending}
                        title={
                          debt.fromEmail
                            ? `Email reminder to ${debt.fromEmail}`
                            : 'Guest member has no email address'
                        }
                        onClick={() =>
                          remindMutation.mutate({
                            fromMemberId: debt.fromMemberId,
                            toMemberId: debt.toMemberId,
                            amount: debt.amountMinor,
                            note: '',
                          })
                        }
                        leftIcon={<Bell className="h-3.5 w-3.5" />}
                      >
                        Remind
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}

      {/* Tab 2: Shared Expenses */}
      {activeTab === 'expenses' ? (
        <section className="glass-panel rounded-2xl p-5">
          {expenses.length === 0 ? (
            <EmptyState
              illustration="groupSplit"
              illustrationTone="accent"
              title="No shared expenses yet"
              description="Split dinner, rent, or travel bills using equal, exact, percentage, or shares modes."
              actionLabel="Add First Expense"
              onAction={() => {
                setEditingExpense(null);
                setSplitModalOpen(true);
              }}
            />
          ) : (
            <ul className="divide-y divide-line/60">
              {expenses.map((expense) => {
                const payerSummary = expense.paidBy
                  .map(
                    (p) =>
                      `${memberNameMap.get(p.memberId) ?? 'Member'} (${formatMoney(p.amount, { currency: expense.currency, hideDecimals: true })})`,
                  )
                  .join(', ');

                return (
                  <li
                    key={expense.id}
                    className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-fg">{expense.title}</h3>
                        <span className="text-xs text-fg-muted">
                          · {expense.category} · {GROUP_SPLIT_TYPE_LABELS[expense.splitType]} ·{' '}
                          {formatDate(expense.date, { style: 'medium' })}
                        </span>
                      </div>
                      <p className="text-xs text-fg-secondary">Paid by {payerSummary}</p>
                      <p className="text-xs text-fg-muted tabular-nums">
                        {expense.splits
                          .map(
                            (s) =>
                              `${memberNameMap.get(s.memberId) ?? 'Member'}: ${formatMoney(s.amount, { currency: expense.currency })}`,
                          )
                          .join(' · ')}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="text-right mr-2 tabular-nums">
                        <p className="text-sm font-semibold text-fg">
                          {formatMoney(expense.amount, { currency: expense.currency })}
                        </p>
                        {expense.myShareMinor > 0 ? (
                          <p className="text-[11px] text-fg-muted">
                            Your share:{' '}
                            {formatMoney(expense.myShareMinor, { currency: expense.currency })}
                          </p>
                        ) : null}
                      </div>

                      {expense.myShareMinor > 0 ? (
                        expense.mirroredExpenseId ? (
                          <Link
                            href={ROUTES.EXPENSES}
                            className="inline-flex items-center gap-1 text-xs font-medium text-gain px-2.5 py-1.5 rounded-lg bg-gain-soft/40 hover:underline whitespace-nowrap"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Mirrored
                          </Link>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            loading={
                              mirrorMutation.isPending &&
                              mirrorMutation.variables?.expenseId === expense.id
                            }
                            onClick={() =>
                              mirrorMutation.mutate({
                                expenseId: expense.id,
                                input: { paymentMethod: 'upi' },
                              })
                            }
                            leftIcon={<CopyPlus className="h-3.5 w-3.5" />}
                          >
                            Mirror Share
                          </Button>
                        )
                      ) : null}

                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`Edit ${expense.title}`}
                        onClick={() => {
                          setEditingExpense(expense);
                          setSplitModalOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>

                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`Delete ${expense.title}`}
                        className="text-fg-muted hover:text-loss"
                        onClick={() => setDeletingExpense(expense)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {/* Tab 3: Settlements History */}
      {activeTab === 'settlements' ? (
        <section className="glass-panel rounded-2xl p-5">
          {settlements.length === 0 ? (
            <EmptyState
              illustration="lendingHandshake"
              illustrationTone="gain"
              title="No settlements recorded yet"
              description="Record full or partial payments between group members to clear balances."
              actionLabel="Record Settlement"
              onAction={() => openSettleFor()}
            />
          ) : (
            <ul className="divide-y divide-line/60">
              {settlements.map((st) => (
                <li
                  key={st.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-fg">
                      {st.fromName} paid {st.toName}
                      {st.isPartial ? (
                        <span className="text-xs text-warning ml-2 font-normal">
                          · Partial payment
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-fg-muted mt-0.5">
                      {formatDate(st.date, { style: 'medium' })} ·{' '}
                      {GROUP_SETTLEMENT_METHOD_LABELS[st.method]}
                      {st.notes ? ` · ${st.notes}` : ''}
                    </p>
                  </div>
                  <AmountText
                    amountMinor={st.amount}
                    currency={st.currency}
                    kind="income"
                    className="text-sm font-semibold shrink-0"
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {/* Tab 4: Activity & Audit Trail */}
      {activeTab === 'activity' ? (
        <section className="glass-panel rounded-2xl p-5">
          {activities.length === 0 ? (
            <EmptyState
              illustration="activityLog"
              illustrationTone="info"
              title="No group activity yet"
              description="Edits, deletions, settlements, member invites, and reminders are audited here."
            />
          ) : (
            <ul className="divide-y divide-line/60">
              {activities.map((item) => (
                <li key={item.id} className="py-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-fg">{item.actorName}</span>
                    <span className="text-fg-muted tabular-nums">
                      {formatDateTime(item.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm text-fg-secondary">{item.summary}</p>
                  {item.changes.length > 0 ? (
                    <ul className="pl-3 border-l border-line space-y-0.5 text-xs text-fg-muted">
                      {item.changes.map((diff, idx) => (
                        <li key={idx} className="tabular-nums">
                          {diff.field}: {diff.before} → {diff.after}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {/* Modals */}
      <GroupFormModal
        key={editGroupOpen ? `edit-${group.id}` : 'edit-closed'}
        open={editGroupOpen}
        onClose={() => setEditGroupOpen(false)}
        editingGroup={group}
        submitting={updateGroupMutation.isPending}
        onSubmit={async (payload) => {
          await updateGroupMutation.mutateAsync({
            name: payload.name,
            icon: payload.icon,
            color: payload.color,
            currency: payload.currency,
          });
          setEditGroupOpen(false);
        }}
      />

      <MemberInviteModal
        open={membersOpen}
        onClose={() => setMembersOpen(false)}
        members={group.members}
        memberBalances={balances.members}
        createdBy={group.createdBy}
        currency={group.currency}
        adding={addMemberMutation.isPending}
        removing={removeMemberMutation.isPending}
        onAddMember={async (input) => {
          await addMemberMutation.mutateAsync(input);
        }}
        onRemoveMember={async (memberId) => {
          await removeMemberMutation.mutateAsync(memberId);
        }}
      />

      <SplitEditorModal
        key={`${splitModalOpen ? 'open' : 'closed'}-${editingExpense?.id ?? 'new'}`}
        open={splitModalOpen}
        onClose={() => {
          setSplitModalOpen(false);
          setEditingExpense(null);
        }}
        members={group.members}
        myMemberId={group.myMemberId}
        currency={group.currency}
        editingExpense={editingExpense}
        submitting={createExpenseMutation.isPending || updateExpenseMutation.isPending}
        onSubmit={async (payload) => {
          if (editingExpense) {
            await updateExpenseMutation.mutateAsync({
              expenseId: editingExpense.id,
              input: payload,
            });
          } else {
            await createExpenseMutation.mutateAsync(payload);
          }
          setSplitModalOpen(false);
          setEditingExpense(null);
        }}
      />

      <SettleModal
        key={`${settleOpen ? 'open' : 'closed'}-${settlePrefill?.fromMemberId ?? ''}-${settlePrefill?.toMemberId ?? ''}`}
        open={settleOpen}
        onClose={() => {
          setSettleOpen(false);
          setSettlePrefill(null);
        }}
        members={group.members}
        currency={group.currency}
        prefill={settlePrefill}
        submitting={settleMutation.isPending}
        onSubmit={async (payload) => {
          await settleMutation.mutateAsync(payload);
          setSettleOpen(false);
          setSettlePrefill(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingExpense)}
        onClose={() => setDeletingExpense(null)}
        onConfirm={async () => {
          if (!deletingExpense) return;
          await deleteExpenseMutation.mutateAsync(deletingExpense.id);
          setDeletingExpense(null);
        }}
        title="Delete group expense?"
        description={
          deletingExpense
            ? `Remove "${deletingExpense.title}" from ${group.name}? Balances will recalculate and an audit trail entry will be kept.`
            : ''
        }
        confirmLabel="Delete Expense"
        loading={deleteExpenseMutation.isPending}
      />

      <ConfirmDialog
        open={deleteGroupOpen}
        onClose={() => setDeleteGroupOpen(false)}
        onConfirm={async () => {
          await deleteGroupMutation.mutateAsync(group.id);
          setDeleteGroupOpen(false);
          router.push(ROUTES.GROUPS);
        }}
        title={`Delete "${group.name}"?`}
        description="This archives the group for all members. Only the group creator can perform this action."
        confirmLabel="Delete Group"
        loading={deleteGroupMutation.isPending}
      />
    </div>
  );
}
