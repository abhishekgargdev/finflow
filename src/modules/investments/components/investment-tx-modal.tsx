'use client';

import { useState } from 'react';
import { FieldWrapper } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import {
  INVESTMENT_TRANSACTION_TYPES,
  type InvestmentTransactionType,
} from '@/constants/investments';
import type { AccountOption } from '@/modules/investments/components/holding-form-modal';
import { useRecordInvestmentTxMutation } from '@/modules/investments/hooks';
import type { HoldingDTO } from '@/modules/investments/schema';

interface InvestmentTxModalProps {
  open: boolean;
  onClose: () => void;
  holding: HoldingDTO;
  accounts: AccountOption[];
  defaultType?: InvestmentTransactionType;
}

const TX_TYPE_LABELS: Record<InvestmentTransactionType, string> = {
  buy: 'Buy Units',
  sell: 'Sell Units',
  sip: 'SIP Installment',
  dividend: 'Dividend Payout',
  interest: 'Interest Credit',
};

const TX_TYPE_OPTIONS = INVESTMENT_TRANSACTION_TYPES.map((t) => ({
  value: t,
  label: TX_TYPE_LABELS[t],
}));

export function InvestmentTxModal({
  open,
  onClose,
  holding,
  accounts,
  defaultType = 'buy',
}: InvestmentTxModalProps) {
  const [type, setType] = useState<InvestmentTransactionType>(defaultType);
  const [quantity, setQuantity] = useState(
    defaultType === 'sip' && holding.sip && holding.currentPriceMinor > 0
      ? String(
          Math.round((holding.sip.amountMinor / holding.currentPriceMinor) * 10_000) / 10_000,
        )
      : '1',
  );
  const [price, setPrice] = useState<number>(
    defaultType === 'dividend' || defaultType === 'interest' ? 0 : holding.currentPriceMinor,
  );
  const [fees, setFees] = useState<number>(0);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [accountId, setAccountId] = useState(holding.accountId ?? '');
  const [syncAccountBalance, setSyncAccountBalance] = useState(Boolean(holding.accountId));
  const [postToIncome, setPostToIncome] = useState(holding.autoPostIncome);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const mutation = useRecordInvestmentTxMutation();
  const isPayout = type === 'dividend' || type === 'interest';

  const accountOptions = [
    { value: '', label: 'None (Portfolio ledger only)' },
    ...accounts.map((a) => ({ value: a.id, label: `${a.name} (${a.currency})` })),
  ];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const parsedQty = isPayout ? 0 : Number(quantity);
    if (!isPayout && (!Number.isFinite(parsedQty) || parsedQty <= 0)) {
      setFormError('Quantity must be greater than zero.');
      return;
    }
    if (price <= 0) {
      setFormError(isPayout ? 'Payout amount must be greater than zero.' : 'Unit price must be > 0.');
      return;
    }

    try {
      await mutation.mutateAsync({
        holdingId: holding.id,
        type,
        quantity: parsedQty,
        price,
        fees,
        date: new Date(`${date}T00:00:00.000Z`),
        accountId: accountId || null,
        notes: notes.trim(),
        syncAccountBalance: Boolean(accountId) && syncAccountBalance,
        postToIncome: isPayout && Boolean(accountId) && postToIncome,
      });
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not record transaction');
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Record Transaction · ${holding.symbol}`}
      description={`${holding.name} · Current qty: ${holding.quantity.toLocaleString()}`}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {formError}
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FieldWrapper label="Transaction Type" htmlFor="inv-tx-type" required>
            <Select
              id="inv-tx-type"
              value={type}
              onChange={(e) => {
                const next = e.target.value as InvestmentTransactionType;
                setType(next);
                if (next === 'dividend' || next === 'interest') setPrice(0);
                else if (price === 0) setPrice(holding.currentPriceMinor);
              }}
              options={TX_TYPE_OPTIONS}
              disabled={mutation.isPending}
            />
          </FieldWrapper>

          <FieldWrapper label="Transaction Date" htmlFor="inv-tx-date" required>
            <Input
              id="inv-tx-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              disabled={mutation.isPending}
            />
          </FieldWrapper>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {!isPayout ? (
            <FieldWrapper label="Quantity" htmlFor="inv-tx-qty" required>
              <Input
                id="inv-tx-qty"
                type="number"
                step="any"
                min="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                disabled={mutation.isPending}
              />
            </FieldWrapper>
          ) : null}

          <div className={isPayout ? 'sm:col-span-2' : ''}>
            <FieldWrapper
              label={isPayout ? 'Gross Payout Amount' : 'Price per Unit'}
              htmlFor="inv-tx-price"
              required
            >
              <MoneyInput
                id="inv-tx-price"
                value={price}
                onChange={(v) => setPrice(v ?? 0)}
                currency={holding.currency}
                disabled={mutation.isPending}
              />
            </FieldWrapper>
          </div>

          <FieldWrapper label="Fees / Charges" htmlFor="inv-tx-fees">
            <MoneyInput
              id="inv-tx-fees"
              value={fees}
              onChange={(v) => setFees(v ?? 0)}
              currency={holding.currency}
              disabled={mutation.isPending}
            />
          </FieldWrapper>
        </div>

        <FieldWrapper label="Linked Account" htmlFor="inv-tx-acct">
          <Select
            id="inv-tx-acct"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            options={accountOptions}
            disabled={mutation.isPending}
          />
        </FieldWrapper>

        {accountId ? (
          <div className="space-y-2 text-xs text-fg-muted">
            {isPayout ? (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={postToIncome}
                  onChange={(e) => setPostToIncome(e.target.checked)}
                  className="h-4 w-4 rounded accent-accent"
                />
                <span>Auto-post net payout to Income & credit account balance</span>
              </label>
            ) : (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncAccountBalance}
                  onChange={(e) => setSyncAccountBalance(e.target.checked)}
                  className="h-4 w-4 rounded accent-accent"
                />
                <span>
                  {type === 'sell'
                    ? 'Credit net sale proceeds to linked account'
                    : 'Deduct total cost + fees from linked account'}
                </span>
              </label>
            )}
          </div>
        ) : null}

        <FieldWrapper label="Notes (optional)" htmlFor="inv-tx-notes">
          <Input
            id="inv-tx-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Broker order ID, dividend FY..."
            disabled={mutation.isPending}
          />
        </FieldWrapper>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
          <Button type="button" variant="ghost" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Save Transaction
          </Button>
        </div>
      </form>
    </Modal>
  );
}
