'use client';

import { useState, type FormEvent } from 'react';
import { FieldWrapper } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import type { CurrencyCode } from '@/constants/currencies';
import {
  GROUP_SETTLEMENT_METHODS,
  GROUP_SETTLEMENT_METHOD_LABELS,
  type GroupSettlementMethod,
} from '@/constants/groups';
import { toInputDateString } from '@/lib/date';
import { formatMoney } from '@/lib/money';
import type {
  GroupMemberDTO,
  RecordSettlementInput,
  SimplifiedDebtDTO,
} from '@/modules/groups/schema';

export interface SettleModalProps {
  open: boolean;
  onClose: () => void;
  members: readonly GroupMemberDTO[];
  currency: CurrencyCode;
  prefill?: SimplifiedDebtDTO | null;
  submitting: boolean;
  onSubmit: (payload: RecordSettlementInput) => Promise<void> | void;
}

const METHOD_OPTIONS = GROUP_SETTLEMENT_METHODS.map((method) => ({
  value: method,
  label: GROUP_SETTLEMENT_METHOD_LABELS[method],
}));

export function SettleModal({
  open,
  onClose,
  members,
  currency,
  prefill = null,
  submitting,
  onSubmit,
}: SettleModalProps) {
  const [fromId, setFromId] = useState(prefill?.fromMemberId ?? members[0]?.memberId ?? '');
  const [toId, setToId] = useState(
    prefill?.toMemberId ?? members[1]?.memberId ?? members[0]?.memberId ?? '',
  );
  const [amountMinor, setAmountMinor] = useState<number | null>(prefill?.amountMinor ?? null);
  const [method, setMethod] = useState<GroupSettlementMethod>('upi');
  const [dateStr, setDateStr] = useState(toInputDateString(new Date()));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const memberOptions = members.map((m) => ({ value: m.memberId, label: m.name }));
  const isPartial =
    prefill && amountMinor !== null && amountMinor > 0 && amountMinor < prefill.amountMinor;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!fromId || !toId || fromId === toId) {
      setError('Select two different members');
      return;
    }
    if (!amountMinor || amountMinor <= 0) {
      setError('Enter a positive settlement amount');
      return;
    }
    setError(null);
    await onSubmit({
      from: fromId,
      to: toId,
      amount: Math.trunc(amountMinor),
      method,
      date: new Date(`${dateStr}T12:00:00.000Z`).toISOString(),
      notes: notes.trim(),
    });
  };

  return (
    <Modal
      open={open}
      onClose={submitting ? () => undefined : onClose}
      title="Record Settlement"
      description="Record a full or partial payment between group members."
      size="sm"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="settle-form" loading={submitting}>
            {isPartial ? 'Record Partial Payment' : 'Record Settlement'}
          </Button>
        </>
      }
    >
      <form id="settle-form" onSubmit={handleSubmit} className="space-y-4">
        <FieldWrapper label="Paid By (Debtor)" htmlFor="settle-from" required>
          <Select
            id="settle-from"
            value={fromId}
            onChange={(e) => setFromId(e.target.value)}
            options={memberOptions}
            disabled={submitting}
          />
        </FieldWrapper>

        <FieldWrapper label="Paid To (Creditor)" htmlFor="settle-to" required>
          <Select
            id="settle-to"
            value={toId}
            onChange={(e) => setToId(e.target.value)}
            options={memberOptions}
            disabled={submitting}
          />
        </FieldWrapper>

        <FieldWrapper
          label="Amount"
          htmlFor="settle-amount"
          required
          hint={
            prefill
              ? `Suggested full balance: ${formatMoney(prefill.amountMinor, { currency })}. Enter less for a partial payment.`
              : undefined
          }
        >
          <MoneyInput
            id="settle-amount"
            value={amountMinor}
            onChange={setAmountMinor}
            currency={currency}
            disabled={submitting}
          />
        </FieldWrapper>

        <div className="grid grid-cols-2 gap-3">
          <FieldWrapper label="Method" htmlFor="settle-method">
            <Select
              id="settle-method"
              value={method}
              onChange={(e) => setMethod(e.target.value as GroupSettlementMethod)}
              options={METHOD_OPTIONS}
              disabled={submitting}
            />
          </FieldWrapper>

          <FieldWrapper label="Date" htmlFor="settle-date">
            <Input
              id="settle-date"
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              disabled={submitting}
            />
          </FieldWrapper>
        </div>

        <FieldWrapper label="Note (optional)" htmlFor="settle-notes">
          <Input
            id="settle-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., UPI Ref #4129"
            disabled={submitting}
          />
        </FieldWrapper>

        {error ? <p className="text-xs text-loss">{error}</p> : null}
      </form>
    </Modal>
  );
}
