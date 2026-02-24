'use client';

import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { FieldWrapper } from '@/components/common/form-field';
import { FormSubmitOverlay } from '@/components/loaders';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES, ROUTES } from '@/constants/routes';
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes-guard';
import { http } from '@/lib/http';

export interface QuickAddFormProps {
  onSuccess?: () => void;
  onCancel?: () => void;
}

/**
 * Shared Quick-Add transaction form rendered both inside the intercepting @modal route
 * and on the standalone /quick-add page. Protects unsaved input via useUnsavedChangesGuard.
 */
export function QuickAddForm({ onSuccess, onCancel }: QuickAddFormProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [title, setTitle] = useState('');
  const [amountMajor, setAmountMajor] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isDirty = title.trim().length > 0 || amountMajor.trim().length > 0 || notes.trim().length > 0;
  const { confirmLeave } = useUnsavedChangesGuard(isDirty);

  const handleCancel = async () => {
    const allowed = await confirmLeave();
    if (!allowed) return;
    if (onCancel) {
      onCancel();
    } else {
      router.push(ROUTES.DASHBOARD);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const numeric = Number(amountMajor);
    if (!title.trim() || !Number.isFinite(numeric) || numeric <= 0) {
      toast({
        variant: 'warning',
        title: 'Enter a title and valid positive amount',
      });
      return;
    }

    setSubmitting(true);
    try {
      const amountPaise = Math.round(numeric * 100);
      if (kind === 'expense') {
        await http.post(API_ROUTES.EXPENSES, {
          title: title.trim(),
          amount: amountPaise,
          date: new Date(`${date}T00:00:00.000Z`).toISOString(),
          notes: notes.trim() || undefined,
        });
      } else {
        await http.post(API_ROUTES.INCOME, {
          source: title.trim(),
          amount: amountPaise,
          date: new Date(`${date}T00:00:00.000Z`).toISOString(),
          notes: notes.trim() || undefined,
        });
      }

      toast({
        variant: 'success',
        title: kind === 'expense' ? 'Expense recorded' : 'Income recorded',
        description: `${title.trim()} saved to your ledger.`,
      });

      if (onSuccess) {
        onSuccess();
      } else {
        router.push(kind === 'expense' ? ROUTES.EXPENSES : ROUTES.INCOME);
      }
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not save transaction',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="relative space-y-4">
      <FormSubmitOverlay active={submitting} label="Recording transaction…" />

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setKind('expense')}
          className={`flex items-center justify-center gap-2 min-h-[44px] rounded-xl border text-sm font-medium transition-colors cursor-pointer ${
            kind === 'expense'
              ? 'border-loss bg-loss-soft/50 text-loss'
              : 'border-line bg-surface-subtle/40 text-fg-secondary hover:text-fg'
          }`}
        >
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          Expense
        </button>
        <button
          type="button"
          onClick={() => setKind('income')}
          className={`flex items-center justify-center gap-2 min-h-[44px] rounded-xl border text-sm font-medium transition-colors cursor-pointer ${
            kind === 'income'
              ? 'border-gain bg-gain-soft/50 text-gain'
              : 'border-line bg-surface-subtle/40 text-fg-secondary hover:text-fg'
          }`}
        >
          <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
          Income
        </button>
      </div>

      <FieldWrapper
        label={kind === 'expense' ? 'Merchant or title' : 'Income source'}
        htmlFor="quick-add-title"
        required
      >
        <Input
          id="quick-add-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={kind === 'expense' ? 'e.g., Groceries' : 'e.g., Monthly Salary'}
          disabled={submitting}
          required
        />
      </FieldWrapper>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <FieldWrapper label="Amount (major units)" htmlFor="quick-add-amount" required>
          <Input
            id="quick-add-amount"
            type="number"
            step="0.01"
            min="0.01"
            value={amountMajor}
            onChange={(e) => setAmountMajor(e.target.value)}
            placeholder="0.00"
            className="tabular-nums"
            disabled={submitting}
            required
          />
        </FieldWrapper>

        <FieldWrapper label="Date" htmlFor="quick-add-date" required>
          <Input
            id="quick-add-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            disabled={submitting}
            required
          />
        </FieldWrapper>
      </div>

      <FieldWrapper label="Notes (optional)" htmlFor="quick-add-notes">
        <Input
          id="quick-add-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional note or reference"
          disabled={submitting}
        />
      </FieldWrapper>

      <div className="flex items-center justify-end gap-2.5 pt-2">
        <Button variant="ghost" onClick={() => void handleCancel()} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" loading={submitting}>
          Save {kind === 'expense' ? 'Expense' : 'Income'}
        </Button>
      </div>
    </form>
  );
}
