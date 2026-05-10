'use client';

import { AlertCircle, CheckCircle2, Paperclip, Trash2 } from 'lucide-react';
import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { FieldWrapper } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import type { CurrencyCode } from '@/constants/currencies';
import {
  GROUP_DEFAULT_CATEGORIES,
  GROUP_SPLIT_TYPES,
  GROUP_SPLIT_TYPE_LABELS,
  type GroupSplitType,
} from '@/constants/groups';
import { API_ROUTES } from '@/constants/routes';
import { toInputDateString } from '@/lib/date';
import { http } from '@/lib/http';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import { computeGroupSplits } from '@/modules/groups/calculations';
import type {
  CreateGroupExpenseInput,
  GroupExpenseDTO,
  GroupMemberDTO,
  GroupReceiptDTO,
} from '@/modules/groups/schema';

export interface SplitEditorModalProps {
  open: boolean;
  onClose: () => void;
  members: readonly GroupMemberDTO[];
  myMemberId: string | null;
  currency: CurrencyCode;
  editingExpense?: GroupExpenseDTO | null;
  submitting: boolean;
  onSubmit: (payload: CreateGroupExpenseInput) => Promise<void> | void;
}

const CATEGORY_OPTIONS = GROUP_DEFAULT_CATEGORIES.map((c) => ({ value: c, label: c }));

export function SplitEditorModal({
  open,
  onClose,
  members,
  myMemberId,
  currency,
  editingExpense = null,
  submitting,
  onSubmit,
}: SplitEditorModalProps) {
  const defaultPayerId =
    editingExpense?.paidBy[0]?.memberId ?? myMemberId ?? members[0]?.memberId ?? '';

  const [title, setTitle] = useState(editingExpense?.title ?? '');
  const [totalMinor, setTotalMinor] = useState<number | null>(editingExpense?.amount ?? null);
  const [category, setCategory] = useState(editingExpense?.category ?? 'Food');
  const [dateStr, setDateStr] = useState(
    toInputDateString(editingExpense?.date ?? new Date()),
  );
  const [notes, setNotes] = useState(editingExpense?.notes ?? '');
  const [receipt, setReceipt] = useState<GroupReceiptDTO | null>(editingExpense?.receipt ?? null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);

  // Payers (single or multi-payer)
  const [multiPayer, setMultiPayer] = useState((editingExpense?.paidBy.length ?? 0) > 1);
  const [singlePayerId, setSinglePayerId] = useState(defaultPayerId);
  const [payerAmounts, setPayerAmounts] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const p of editingExpense?.paidBy ?? []) {
      map[p.memberId] = p.amount;
    }
    return map;
  });

  // Splits
  const [splitType, setSplitType] = useState<GroupSplitType>(
    editingExpense?.splitType ?? 'equal',
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    editingExpense
      ? editingExpense.splits.map((s) => s.memberId)
      : members.map((m) => m.memberId),
  );
  const [exactValues, setExactValues] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const s of editingExpense?.splits ?? []) map[s.memberId] = s.amount;
    return map;
  });
  const [pctValues, setPctValues] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    const even = members.length > 0 ? (100 / members.length).toFixed(2) : '100';
    for (const m of members) {
      const existing = editingExpense?.splits.find((s) => s.memberId === m.memberId);
      map[m.memberId] =
        existing?.percentage !== undefined ? String(existing.percentage) : even;
    }
    return map;
  });
  const [shareValues, setShareValues] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const m of members) {
      const existing = editingExpense?.splits.find((s) => s.memberId === m.memberId);
      map[m.memberId] = existing?.shares !== undefined ? String(existing.shares) : '1';
    }
    return map;
  });
  const [formError, setFormError] = useState<string | null>(null);

  const safeTotal = Math.max(0, Math.trunc(totalMinor ?? 0));

  const paidByList = useMemo(() => {
    if (!multiPayer) {
      return singlePayerId && safeTotal > 0
        ? [{ memberId: singlePayerId, amount: safeTotal }]
        : [];
    }
    return members
      .map((m) => ({ memberId: m.memberId, amount: Math.max(0, Math.trunc(payerAmounts[m.memberId] ?? 0)) }))
      .filter((p) => p.amount > 0);
  }, [multiPayer, singlePayerId, safeTotal, members, payerAmounts]);

  const paidSum = paidByList.reduce((sum, p) => sum + p.amount, 0);
  const paidRemaining = safeTotal - paidSum;
  const primaryPayerId = paidByList[0]?.memberId ?? singlePayerId;

  const splitComputation = useMemo(() => {
    const activeMembers =
      splitType === 'equal'
        ? selectedIds.map((memberId) => ({ memberId }))
        : members.map((m) => ({
            memberId: m.memberId,
            amount: exactValues[m.memberId] ?? 0,
            percentage: Number.parseFloat(pctValues[m.memberId] ?? '0') || 0,
            shares: Number.parseFloat(shareValues[m.memberId] ?? '0') || 0,
          }));

    return computeGroupSplits({
      splitType,
      totalMinor: safeTotal,
      primaryPayerId,
      participants: activeMembers,
    });
  }, [splitType, selectedIds, members, exactValues, pctValues, shareValues, safeTotal, primaryPayerId]);

  const toggleEqualMember = (memberId: string) => {
    setSelectedIds((prev) =>
      prev.includes(memberId)
        ? prev.length > 1
          ? prev.filter((id) => id !== memberId)
          : prev
        : [...prev, memberId],
    );
  };

  const handleReceiptUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingReceipt(true);
    setFormError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await http.postFormData<GroupReceiptDTO>(API_ROUTES.EXPENSES_RECEIPTS, formData);
      setReceipt(res.data);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Receipt upload failed');
    } finally {
      setUploadingReceipt(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim()) {
      setFormError('Enter an expense title');
      return;
    }
    if (safeTotal <= 0) {
      setFormError('Enter a positive expense amount');
      return;
    }
    if (paidRemaining !== 0 || paidByList.length === 0) {
      setFormError('Payer amounts must match the total expense amount');
      return;
    }
    if (!splitComputation.isValid) {
      setFormError('Splits must sum exactly to the total expense amount');
      return;
    }

    setFormError(null);
    await onSubmit({
      title: title.trim(),
      amount: safeTotal,
      paidBy: paidByList,
      splitType,
      splits: splitComputation.splits,
      category,
      date: new Date(`${dateStr}T12:00:00.000Z`).toISOString(),
      notes: notes.trim(),
      receipt,
    });
  };

  const payerOptions = members.map((m) => ({ value: m.memberId, label: m.name }));
  const isBalanced =
    safeTotal > 0 && paidRemaining === 0 && splitComputation.isValid && splitComputation.remainingMinor === 0;

  return (
    <Modal
      open={open}
      onClose={submitting ? () => undefined : onClose}
      title={editingExpense ? 'Edit Group Expense' : 'Add Group Expense'}
      description="Split equally, by exact amounts, percentages, or shares with automatic paise remainder handling."
      size="lg"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="group-expense-form"
            loading={submitting}
            disabled={!isBalanced || uploadingReceipt}
          >
            {editingExpense ? 'Save Changes' : 'Add Expense'}
          </Button>
        </>
      }
    >
      <form id="group-expense-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FieldWrapper label="Description" htmlFor="ge-title" required>
            <Input
              id="ge-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Dinner at Fisherman's Wharf"
              disabled={submitting}
            />
          </FieldWrapper>

          <FieldWrapper label="Total Amount" htmlFor="ge-amount" required>
            <MoneyInput
              id="ge-amount"
              value={totalMinor}
              onChange={setTotalMinor}
              currency={currency}
              disabled={submitting}
            />
          </FieldWrapper>

          <FieldWrapper label="Category" htmlFor="ge-category">
            <Select
              id="ge-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={CATEGORY_OPTIONS}
              disabled={submitting}
            />
          </FieldWrapper>

          <FieldWrapper label="Date" htmlFor="ge-date" required>
            <Input
              id="ge-date"
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              disabled={submitting}
            />
          </FieldWrapper>
        </div>

        {/* Paid By Section */}
        <div className="space-y-2.5 pt-2 border-t border-line">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-fg">Paid By</span>
            <button
              type="button"
              onClick={() => setMultiPayer((prev) => !prev)}
              className="text-xs font-medium text-accent hover:underline cursor-pointer"
            >
              {multiPayer ? 'Switch to single payer' : 'Multiple payers'}
            </button>
          </div>

          {!multiPayer ? (
            <Select
              aria-label="Paid by member"
              value={singlePayerId}
              onChange={(e) => setSinglePayerId(e.target.value)}
              options={payerOptions}
              disabled={submitting}
            />
          ) : (
            <div className="space-y-2">
              {members.map((member) => (
                <div key={member.memberId} className="grid grid-cols-12 gap-2 items-center">
                  <span className="col-span-5 text-xs text-fg truncate">{member.name}</span>
                  <div className="col-span-7">
                    <MoneyInput
                      value={payerAmounts[member.memberId] ?? null}
                      onChange={(val) =>
                        setPayerAmounts((prev) => ({ ...prev, [member.memberId]: val ?? 0 }))
                      }
                      currency={currency}
                      disabled={submitting}
                    />
                  </div>
                </div>
              ))}
              {paidRemaining !== 0 ? (
                <p className="text-xs text-loss tabular-nums">
                  Payer total off by {formatMoney(Math.abs(paidRemaining), { currency })}
                </p>
              ) : null}
            </div>
          )}
        </div>

        {/* Split Editor */}
        <div className="space-y-3 pt-2 border-t border-line">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-fg">Split Method</span>
            <div
              role="tablist"
              aria-label="Split type"
              className="inline-flex rounded-lg bg-surface-subtle p-0.5 border border-line"
            >
              {GROUP_SPLIT_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  role="tab"
                  aria-selected={splitType === type}
                  onClick={() => setSplitType(type)}
                  className={cn(
                    'px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap',
                    splitType === type
                      ? 'bg-surface text-fg shadow-xs'
                      : 'text-fg-muted hover:text-fg',
                  )}
                >
                  {GROUP_SPLIT_TYPE_LABELS[type]}
                </button>
              ))}
            </div>
          </div>

          <ul className="divide-y divide-line/60 rounded-xl border border-line px-3">
            {members.map((member) => {
              const computed = splitComputation.splits.find(
                (s) => s.memberId === member.memberId,
              );
              const checked = selectedIds.includes(member.memberId);

              return (
                <li
                  key={member.memberId}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  {splitType === 'equal' ? (
                    <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEqualMember(member.memberId)}
                        className="rounded border-line accent-accent"
                      />
                      <span className="text-xs font-medium text-fg truncate">
                        {member.name}
                        {member.memberId === primaryPayerId ? (
                          <span className="text-fg-muted font-normal ml-1">(payer)</span>
                        ) : null}
                      </span>
                    </label>
                  ) : (
                    <span className="text-xs font-medium text-fg truncate min-w-0 flex-1">
                      {member.name}
                    </span>
                  )}

                  {splitType === 'exact' ? (
                    <div className="w-40 shrink-0">
                      <MoneyInput
                        value={exactValues[member.memberId] ?? null}
                        onChange={(val) =>
                          setExactValues((prev) => ({ ...prev, [member.memberId]: val ?? 0 }))
                        }
                        currency={currency}
                        disabled={submitting}
                      />
                    </div>
                  ) : splitType === 'percentage' ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="w-24">
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          max="100"
                          value={pctValues[member.memberId] ?? '0'}
                          onChange={(e) =>
                            setPctValues((prev) => ({
                              ...prev,
                              [member.memberId]: e.target.value,
                            }))
                          }
                          aria-label={`${member.name} percentage`}
                        />
                      </div>
                      <span className="text-xs text-fg-muted w-20 text-right tabular-nums">
                        {formatMoney(computed?.amount ?? 0, { currency })}
                      </span>
                    </div>
                  ) : splitType === 'shares' ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="w-20">
                        <Input
                          type="number"
                          step="0.5"
                          min="0"
                          max="1000"
                          value={shareValues[member.memberId] ?? '0'}
                          onChange={(e) =>
                            setShareValues((prev) => ({
                              ...prev,
                              [member.memberId]: e.target.value,
                            }))
                          }
                          aria-label={`${member.name} shares`}
                        />
                      </div>
                      <span className="text-xs text-fg-muted w-24 text-right tabular-nums">
                        {formatMoney(computed?.amount ?? 0, { currency })}
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs font-semibold text-fg tabular-nums shrink-0">
                      {formatMoney(computed?.amount ?? 0, { currency })}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>

          {/* Live Remaining Indicator */}
          <div
            className={cn(
              'rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs tabular-nums',
              isBalanced
                ? 'border-gain/35 bg-gain-soft/40 text-fg'
                : 'border-warning/35 bg-warning-soft/40 text-fg',
            )}
          >
            <span className="inline-flex items-center gap-1.5 font-medium">
              {isBalanced ? (
                <CheckCircle2 className="h-4 w-4 text-gain shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="h-4 w-4 text-warning shrink-0" aria-hidden="true" />
              )}
              {splitType === 'percentage'
                ? `Total allocated: ${(splitComputation.totalPercentage ?? 0).toFixed(2)}% / 100%`
                : isBalanced
                  ? 'Splits balanced exactly'
                  : 'Remaining to allocate'}
            </span>
            <span className={cn('font-semibold', isBalanced ? 'text-gain' : 'text-loss')}>
              {splitType === 'percentage'
                ? `${(100 - (splitComputation.totalPercentage ?? 0)).toFixed(2)}% left`
                : formatMoney(splitComputation.remainingMinor, { currency, showSign: true })}
            </span>
          </div>
        </div>

        {/* Notes & Receipt */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-line">
          <FieldWrapper label="Notes (optional)" htmlFor="ge-notes">
            <Input
              id="ge-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Bill details or split note"
              disabled={submitting}
            />
          </FieldWrapper>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-fg-secondary block">Receipt (optional)</span>
            {receipt ? (
              <div className="h-11 rounded-xl border border-line bg-surface-subtle/50 px-3 flex items-center justify-between gap-2 text-xs">
                <span className="truncate text-fg">{receipt.name}</span>
                <button
                  type="button"
                  onClick={() => setReceipt(null)}
                  aria-label="Remove receipt"
                  className="text-fg-muted hover:text-loss cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <label className="h-11 rounded-xl border border-dashed border-line hover:border-accent/60 bg-surface-subtle/30 px-3 flex items-center justify-center gap-2 text-xs text-fg-muted cursor-pointer transition-colors">
                <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{uploadingReceipt ? 'Uploading...' : 'Attach receipt (<= 500 KB)'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleReceiptUpload}
                  disabled={uploadingReceipt || submitting}
                  className="sr-only"
                />
              </label>
            )}
          </div>
        </div>

        {formError ? <p className="text-xs text-loss">{formError}</p> : null}
      </form>
    </Modal>
  );
}
