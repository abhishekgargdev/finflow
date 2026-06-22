'use client';

import { motion } from 'motion/react';
import {
  Calendar,
  Landmark,
  Pencil,
  Plus,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import { stagger, staggerItem } from '@/lib/motion';
import { useAccountsQuery } from '@/modules/accounts/hooks';
import {
  useAiSettingsQuery,
  useCreateGoalMutation,
  useDeleteGoalMutation,
  useGenerateGoalPlanMutation,
  useGoalsQuery,
  useUpdateGoalMutation,
} from '../hooks';
import type { GoalDTO } from '../schema';

function defaultDeadlineDate(): Date {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d;
}

export function AdvisorGoalsPanel() {
  const goalsQuery = useGoalsQuery();
  const accountsQuery = useAccountsQuery();
  const settingsQuery = useAiSettingsQuery();
  const createMutation = useCreateGoalMutation();
  const updateMutation = useUpdateGoalMutation();
  const deleteMutation = useDeleteGoalMutation();
  const planMutation = useGenerateGoalPlanMutation();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<GoalDTO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GoalDTO | null>(null);
  const [planningGoalId, setPlanningGoalId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [targetMinor, setTargetMinor] = useState<number>(500_000_00);
  const [currentMinor, setCurrentMinor] = useState<number>(0);
  const [monthlyContributionMinor, setMonthlyContributionMinor] = useState<number>(25_000_00);
  const [deadline, setDeadline] = useState<Date | null>(defaultDeadlineDate());
  const [linkedAccountId, setLinkedAccountId] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  const aiEnabled = settingsQuery.data?.aiEnabled ?? true;
  const accounts = accountsQuery.data?.accounts ?? [];
  const goals = goalsQuery.data ?? [];

  const openCreateModal = () => {
    setEditingGoal(null);
    setName('');
    setTargetMinor(300_000_00);
    setCurrentMinor(0);
    setMonthlyContributionMinor(20_000_00);
    setDeadline(defaultDeadlineDate());
    setLinkedAccountId('');
    setNotes('');
    setModalOpen(true);
  };

  const openEditModal = (goal: GoalDTO) => {
    setEditingGoal(goal);
    setName(goal.name);
    setTargetMinor(goal.targetMinor);
    setCurrentMinor(goal.currentMinor);
    setMonthlyContributionMinor(goal.monthlyContributionMinor);
    setDeadline(new Date(goal.deadline));
    setLinkedAccountId(goal.linkedAccountId ?? '');
    setNotes(goal.notes ?? '');
    setModalOpen(true);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!name.trim() || targetMinor <= 0 || !deadline) return;

    if (editingGoal) {
      await updateMutation.mutateAsync({
        id: editingGoal.id,
        data: {
          name: name.trim(),
          targetMinor,
          currentMinor,
          monthlyContributionMinor,
          deadline,
          linkedAccountId: linkedAccountId || null,
          notes: notes.trim() || null,
        },
      });
    } else {
      await createMutation.mutateAsync({
        name: name.trim(),
        targetMinor,
        currentMinor,
        currency: DEFAULT_CURRENCY,
        monthlyContributionMinor,
        deadline,
        linkedAccountId: linkedAccountId || null,
        notes: notes.trim() || undefined,
      });
    }
    setModalOpen(false);
  };

  const handleGeneratePlan = async (goalId: string) => {
    setPlanningGoalId(goalId);
    try {
      await planMutation.mutateAsync(goalId);
    } finally {
      setPlanningGoalId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-fg">Financial Goals</h2>
          <p className="text-xs text-fg-muted">
            Link a FinFlow account for live balance tracking and generate AI monthly savings plans.
          </p>
        </div>
        <Button
          type="button"
          onClick={openCreateModal}
          leftIcon={<Plus className="h-4 w-4" />}
        >
          New Goal
        </Button>
      </div>

      {goalsQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 2 }).map((_, idx) => (
            <Card key={idx} variant="glass" padding="lg" className="space-y-3">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-20 w-full" />
            </Card>
          ))}
        </div>
      ) : goalsQuery.isError ? (
        <ErrorState
          message="Could not load financial goals."
          onRetry={() => void goalsQuery.refetch()}
        />
      ) : goals.length === 0 ? (
        <EmptyState
          illustration="goalTarget"
          illustrationTone="gain"
          title="No financial goals yet"
          description="Set a target such as a 6-month Emergency Fund, Home Down Payment, or Travel Corpus and let AI build a monthly savings plan."
          actionLabel="Create First Goal"
          onAction={openCreateModal}
        />
      ) : (
        <motion.div
          variants={stagger}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          {goals.map((goal) => {
            const currency = goal.currency as CurrencyCode;
            const isPlanning = planningGoalId === goal.id && planMutation.isPending;

            return (
              <motion.div key={goal.id} variants={staggerItem}>
                <Card variant="glass" padding="lg" className="space-y-4 h-full flex flex-col justify-between">
                  <div className="space-y-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-fg truncate">{goal.name}</h3>
                          <Badge variant={goal.onTrack ? 'gain' : 'warning'}>
                            {goal.progressPercent >= 100
                              ? 'Completed'
                              : goal.onTrack
                                ? 'On Track'
                                : 'Needs Boost'}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-fg-muted">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                            Due {goal.deadline.slice(0, 10)} ({goal.monthsRemaining} mo left)
                          </span>
                          {goal.linkedAccountName ? (
                            <span className="inline-flex items-center gap-1 text-accent">
                              <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
                              {goal.linkedAccountName}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(goal)}
                          aria-label={`Edit ${goal.name}`}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-fg-muted hover:text-fg hover:bg-surface-subtle cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(goal)}
                          aria-label={`Delete ${goal.name}`}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-fg-muted hover:text-loss hover:bg-loss/10 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="text-fg-secondary">
                          <AmountText
                            amountMinor={goal.effectiveCurrentMinor}
                            currency={currency}
                            className="font-semibold text-fg"
                          />{' '}
                          of{' '}
                          <AmountText
                            amountMinor={goal.targetMinor}
                            currency={currency}
                            className="text-fg-muted"
                          />
                        </span>
                        <span className="font-semibold text-accent tabular-nums">
                          {goal.progressPercent.toFixed(1)}%
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-surface-subtle overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-accent to-gain transition-all duration-500"
                          style={{ width: `${Math.min(100, goal.progressPercent)}%` }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="rounded-xl border border-line bg-surface-subtle/50 p-2.5">
                        <p className="text-[11px] text-fg-muted">Required / month</p>
                        <AmountText
                          amountMinor={goal.requiredMonthlyMinor}
                          currency={currency}
                          className="text-sm font-semibold text-fg"
                        />
                      </div>
                      <div className="rounded-xl border border-line bg-surface-subtle/50 p-2.5">
                        <p className="text-[11px] text-fg-muted">Your planned / month</p>
                        <AmountText
                          amountMinor={goal.monthlyContributionMinor}
                          currency={currency}
                          className="text-sm font-semibold text-fg"
                        />
                      </div>
                    </div>

                    {goal.aiPlan ? (
                      <div className="rounded-xl border border-accent/25 bg-accent-soft/15 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
                            <Sparkles className="h-3.5 w-3.5" />
                            AI Monthly Plan
                          </span>
                          <Badge
                            variant={
                              goal.aiPlan.feasibility === 'comfortable'
                                ? 'gain'
                                : goal.aiPlan.feasibility === 'stretch'
                                  ? 'warning'
                                  : 'loss'
                            }
                            className="capitalize"
                          >
                            {goal.aiPlan.feasibility}
                          </Badge>
                        </div>
                        <p className="text-xs text-fg leading-relaxed">{goal.aiPlan.summary}</p>
                        {goal.aiPlan.tips.length > 0 ? (
                          <ul className="list-disc pl-4 space-y-1 text-xs text-fg-secondary">
                            {goal.aiPlan.tips.map((tip, idx) => (
                              <li key={idx}>{tip}</li>
                            ))}
                          </ul>
                        ) : null}
                        <p className="text-[10px] text-fg-muted">{goal.aiPlan.disclaimer}</p>
                      </div>
                    ) : null}
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={isPlanning}
                    disabled={!aiEnabled}
                    onClick={() => void handleGeneratePlan(goal.id)}
                    leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                    className="w-full"
                  >
                    {goal.aiPlan ? 'Regenerate AI Monthly Plan' : 'Generate AI Monthly Plan'}
                  </Button>
                </Card>
              </motion.div>
            );
          })}
        </motion.div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingGoal ? 'Edit Financial Goal' : 'Create Financial Goal'}
        description="Track target savings with optional live balance sync from a FinFlow account."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="goal-name" className="block text-xs font-medium text-fg-secondary">
              Goal Name
            </label>
            <Input
              id="goal-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g., 6-Month Emergency Fund"
              required
              maxLength={80}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="goal-target" className="block text-xs font-medium text-fg-secondary">
                Target Amount
              </label>
              <MoneyInput
                id="goal-target"
                value={targetMinor}
                onChange={(val) => setTargetMinor(val ?? 0)}
                currency={DEFAULT_CURRENCY}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="goal-current" className="block text-xs font-medium text-fg-secondary">
                Current Saved
              </label>
              <MoneyInput
                id="goal-current"
                value={currentMinor}
                onChange={(val) => setCurrentMinor(val ?? 0)}
                currency={DEFAULT_CURRENCY}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="goal-monthly" className="block text-xs font-medium text-fg-secondary">
                Monthly Contribution
              </label>
              <MoneyInput
                id="goal-monthly"
                value={monthlyContributionMinor}
                onChange={(val) => setMonthlyContributionMinor(val ?? 0)}
                currency={DEFAULT_CURRENCY}
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-fg-secondary">Target Deadline</span>
              <DatePicker
                value={deadline}
                onChange={(nextDate) => setDeadline(nextDate)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="goal-account" className="block text-xs font-medium text-fg-secondary">
              Link Account (Optional)
            </label>
            <Select
              id="goal-account"
              value={linkedAccountId}
              onChange={(event) => setLinkedAccountId(event.target.value)}
              options={[
                { value: '', label: 'Manual balance (unlinked)' },
                ...accounts.map((acc) => ({
                  value: acc.id,
                  label: `${acc.name} (${acc.type})`,
                })),
              ]}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="goal-notes" className="block text-xs font-medium text-fg-secondary">
              Notes
            </label>
            <Input
              id="goal-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Optional milestones or funding source"
              maxLength={500}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              loading={createMutation.isPending || updateMutation.isPending}
              disabled={!name.trim() || targetMinor <= 0}
            >
              {editingGoal ? 'Save Changes' : 'Create Goal'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteMutation.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
        title="Delete financial goal?"
        description={`Remove "${deleteTarget?.name ?? ''}" from your active goals?`}
        confirmLabel="Delete Goal"
        variant="danger"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
