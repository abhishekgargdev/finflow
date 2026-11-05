'use client';

import { useState } from 'react';
import { FieldWrapper } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type { CurrencyCode } from '@/constants/currencies';
import {
  LIABILITY_TYPES,
  LIABILITY_TYPE_META,
  type LiabilityType,
} from '@/constants/networth';
import type {
  CreateLiabilityInput,
  LiabilityDTO,
  UpdateLiabilityInput,
} from '@/modules/networth/schema';

interface BorrowedLoanOption {
  id: string;
  label: string;
}

interface LiabilityFormModalProps {
  open: boolean;
  onClose: () => void;
  currency: CurrencyCode;
  editingLiability: LiabilityDTO | null;
  borrowedLoans: BorrowedLoanOption[];
  submitting: boolean;
  onCreate: (input: CreateLiabilityInput) => Promise<void>;
  onUpdate: (id: string, input: UpdateLiabilityInput) => Promise<void>;
}

const LIABILITY_TYPE_OPTIONS = LIABILITY_TYPES.map((type) => ({
  value: type,
  label: LIABILITY_TYPE_META[type].label,
}));

function LiabilityFormBody({
  currency,
  editingLiability,
  borrowedLoans,
  submitting,
  onClose,
  onCreate,
  onUpdate,
}: Omit<LiabilityFormModalProps, 'open'>) {
  const [name, setName] = useState(editingLiability?.name ?? '');
  const [type, setType] = useState<LiabilityType>(editingLiability?.type ?? 'home_loan');
  const [outstanding, setOutstanding] = useState<number | null>(
    editingLiability ? editingLiability.outstanding : null,
  );
  const [interestRate, setInterestRate] = useState(
    editingLiability ? String(editingLiability.interestRate) : '8.5',
  );
  const [emi, setEmi] = useState<number | null>(editingLiability ? editingLiability.emi : 0);
  const [lenderName, setLenderName] = useState(editingLiability?.lenderName ?? '');
  const [linkedLoanId, setLinkedLoanId] = useState(editingLiability?.linkedLoanId ?? '');
  const [notes, setNotes] = useState(editingLiability?.notes ?? '');
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setFormError('Liability name must be at least 2 characters.');
      return;
    }
    if (outstanding === null || outstanding < 0) {
      setFormError('Enter a valid outstanding balance.');
      return;
    }
    const parsedRate = Number(interestRate || '0');
    if (Number.isNaN(parsedRate) || parsedRate < 0 || parsedRate > 200) {
      setFormError('Interest rate must be between 0% and 200%.');
      return;
    }

    setFormError(null);
    const payload: CreateLiabilityInput = {
      name: name.trim(),
      type,
      currency,
      outstanding,
      interestRate: parsedRate,
      emi: emi ?? 0,
      lenderName: lenderName.trim(),
      linkedLoanId: linkedLoanId || null,
      notes: notes.trim(),
    };

    if (editingLiability) {
      await onUpdate(editingLiability.id, payload);
    } else {
      await onCreate(payload);
    }
    onClose();
  };

  const loanOptions = [
    { value: '', label: 'Standalone liability (not linked)' },
    ...borrowedLoans.map((loan) => ({ value: loan.id, label: loan.label })),
  ];

  return (
    <form id="liability-form" onSubmit={handleSubmit} className="space-y-4">
      {formError ? (
        <div
          role="alert"
          className="rounded-xl border border-loss/40 bg-loss-soft px-3.5 py-2.5 text-xs text-loss"
        >
          {formError}
        </div>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FieldWrapper label="Liability Name" htmlFor="liab-name" required>
          <Input
            id="liab-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. HDFC Home Loan"
            disabled={submitting}
            required
          />
        </FieldWrapper>

        <FieldWrapper label="Category" htmlFor="liab-type" required>
          <Select
            id="liab-type"
            value={type}
            onChange={(e) => setType(e.target.value as LiabilityType)}
            options={LIABILITY_TYPE_OPTIONS}
            disabled={submitting}
          />
        </FieldWrapper>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FieldWrapper label="Outstanding Principal" htmlFor="liab-outstanding" required>
          <MoneyInput
            id="liab-outstanding"
            value={outstanding}
            onChange={setOutstanding}
            currency={currency}
            disabled={submitting}
          />
        </FieldWrapper>

        <FieldWrapper label="Monthly EMI" htmlFor="liab-emi">
          <MoneyInput
            id="liab-emi"
            value={emi}
            onChange={setEmi}
            currency={currency}
            disabled={submitting}
          />
        </FieldWrapper>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FieldWrapper label="Interest Rate (% p.a.)" htmlFor="liab-rate">
          <Input
            id="liab-rate"
            type="number"
            min="0"
            max="200"
            step="0.1"
            value={interestRate}
            onChange={(e) => setInterestRate(e.target.value)}
            disabled={submitting}
          />
        </FieldWrapper>

        <FieldWrapper label="Bank / Lender" htmlFor="liab-lender">
          <Input
            id="liab-lender"
            value={lenderName}
            onChange={(e) => setLenderName(e.target.value)}
            placeholder="e.g. HDFC Bank"
            disabled={submitting}
          />
        </FieldWrapper>
      </div>

      {borrowedLoans.length > 0 ? (
        <FieldWrapper
          label="Link to Lending Module Loan (Optional)"
          htmlFor="liab-linked-loan"
          hint="Linked loans sync live outstanding balance automatically without double-counting."
        >
          <Select
            id="liab-linked-loan"
            value={linkedLoanId}
            onChange={(e) => setLinkedLoanId(e.target.value)}
            options={loanOptions}
            disabled={submitting}
          />
        </FieldWrapper>
      ) : null}

      <FieldWrapper label="Notes" htmlFor="liab-notes">
        <Textarea
          id="liab-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          placeholder="Loan account suffix, tenure remaining, prepayment terms"
          disabled={submitting}
        />
      </FieldWrapper>
    </form>
  );
}

export function LiabilityFormModal({
  open,
  onClose,
  currency,
  editingLiability,
  borrowedLoans,
  submitting,
  onCreate,
  onUpdate,
}: LiabilityFormModalProps) {
  return (
    <Modal
      open={open}
      onClose={submitting ? () => undefined : onClose}
      size="md"
      title={editingLiability ? 'Edit Liability' : 'Add Liability'}
      description="Track mortgages, car loans, personal loans, or card balances. Link an existing Lending record to avoid double-counting."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="liability-form" loading={submitting}>
            {editingLiability ? 'Save Changes' : 'Add Liability'}
          </Button>
        </>
      }
    >
      {open ? (
        <LiabilityFormBody
          key={
            editingLiability
              ? `${editingLiability.id}:${editingLiability.updatedAt}`
              : 'new-liability'
          }
          currency={currency}
          editingLiability={editingLiability}
          borrowedLoans={borrowedLoans}
          submitting={submitting}
          onClose={onClose}
          onCreate={onCreate}
          onUpdate={onUpdate}
        />
      ) : null}
    </Modal>
  );
}
