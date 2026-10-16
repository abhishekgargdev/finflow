'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import { useAccountsQuery } from '@/modules/accounts/hooks';
import { useCategoryTreeQuery } from '@/modules/categories/hooks';
import { usePayBillMutation } from '../hooks';
import type { BillDTO } from '../schema';

export interface PayBillModalProps {
  open: boolean;
  onClose: () => void;
  bill: BillDTO | null;
  overrideDueDate?: string | null;
}

export function PayBillModal(props: PayBillModalProps) {
  if (!props.bill) return null;
  const modalKey = `${props.open ? 'open' : 'closed'}:${props.bill.id}:${props.overrideDueDate ?? props.bill.nextDueDate ?? ''}`;
  return <PayBillModalInner key={modalKey} {...props} bill={props.bill} />;
}

function PayBillModalInner({
  open,
  onClose,
  bill,
  overrideDueDate,
}: Omit<PayBillModalProps, 'bill'> & { bill: BillDTO }) {
  const accountsQuery = useAccountsQuery();
  const categoriesQuery = useCategoryTreeQuery({ type: 'expense' });
  const payMutation = usePayBillMutation();

  const [amountMinor, setAmountMinor] = useState<number | null>(() => bill.amount);
  const [paidDate, setPaidDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [accountId, setAccountId] = useState(() => bill.accountId ?? '');
  const [categoryId, setCategoryId] = useState(() => bill.categoryId ?? '');
  const [notes, setNotes] = useState('');

  const accounts = accountsQuery.data?.accounts ?? [];
  const flatCategories = (categoriesQuery.data?.nodes ?? []).flatMap((node) => [
    { id: node.id, label: node.name },
    ...node.children.map((child) => ({ id: child.id, label: `${node.name} / ${child.name}` })),
  ]);

  const effectiveDueIso = overrideDueDate ?? bill.nextDueDate;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!amountMinor || amountMinor <= 0) return;

    try {
      await payMutation.mutateAsync({
        id: bill.id,
        data: {
          amount: amountMinor,
          dueDate: effectiveDueIso ?? undefined,
          paidDate: `${paidDate}T12:00:00.000Z`,
          accountId: accountId || undefined,
          categoryId: categoryId || undefined,
          notes: notes.trim() || undefined,
        },
      });
      onClose();
    } catch {
      // Error surfaced via toast
    }
  };

  return (
    <Modal
      open={open}
      onClose={payMutation.isPending ? () => undefined : onClose}
      title={`Pay ${bill.name}`}
      description="Logs a linked expense and updates the selected account balance atomically."
      size="md"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={payMutation.isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="pay-bill-form"
            loading={payMutation.isPending}
            disabled={!amountMinor || amountMinor <= 0}
          >
            Confirm payment
          </Button>
        </>
      }
    >
      <form id="pay-bill-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5 flex items-center justify-between text-xs">
          <span className="text-fg-muted">Billing cycle due</span>
          <span className="font-medium text-fg tabular-nums">
            {effectiveDueIso ? effectiveDueIso.slice(0, 10) : 'Current cycle'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="pay-amount">
              Amount paid ({bill.amountType === 'estimated' ? 'adjust actual' : 'fixed'})
            </label>
            <MoneyInput
              id="pay-amount"
              value={amountMinor}
              onChange={setAmountMinor}
              currency={bill.currency}
              disabled={payMutation.isPending}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="pay-date">
              Payment date
            </label>
            <Input
              id="pay-date"
              type="date"
              value={paidDate}
              onChange={(e) => setPaidDate(e.target.value)}
              disabled={payMutation.isPending}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="pay-account">
              Debit account
            </label>
            <Select
              id="pay-account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              disabled={payMutation.isPending}
              options={[
                { value: '', label: 'Use default account' },
                ...accounts.map((a) => ({ value: a.id, label: a.name })),
              ]}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="pay-category">
              Expense category
            </label>
            <Select
              id="pay-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              disabled={payMutation.isPending}
              options={[
                { value: '', label: 'Use default category' },
                ...flatCategories.map((c) => ({ value: c.id, label: c.label })),
              ]}
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-fg-muted mb-1.5" htmlFor="pay-notes">
            Reference / Notes
          </label>
          <Input
            id="pay-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Transaction ID or receipt note (optional)"
            disabled={payMutation.isPending}
          />
        </div>
      </form>
    </Modal>
  );
}
