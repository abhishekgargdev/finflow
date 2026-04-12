'use client';

import { ArrowRight, Check, Pencil, Wand2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState, type FormEvent } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { PAYMENT_METHOD_META } from '@/constants/expenses';
import { formatDate } from '@/lib/date';
import { fadeUp } from '@/lib/motion';
import type { AccountDTO } from '@/modules/accounts/schema';
import type { CategoryTreeNode } from '@/modules/categories/schema';
import {
  getLastUsedExpenseDefaults,
  useCreateExpenseMutation,
  useSmartParseExpenseMutation,
} from '@/modules/expenses/hooks';
import type { SmartParsedExpenseDTO } from '@/modules/expenses/schema';
import { useCurrency } from '@/providers/currency-provider';

export interface SmartAddBarProps {
  accounts: readonly AccountDTO[];
  expenseCategories: readonly CategoryTreeNode[];
  onEditDraft: (draft: SmartParsedExpenseDTO) => void;
}

export function SmartAddBar({ accounts, expenseCategories, onEditDraft }: SmartAddBarProps) {
  const { currency } = useCurrency();
  const parseMutation = useSmartParseExpenseMutation();
  const createMutation = useCreateExpenseMutation();

  const [text, setText] = useState('');
  const [draft, setDraft] = useState<SmartParsedExpenseDTO | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('');

  const topCategories = expenseCategories.map((c) => ({ value: c.id, label: c.name }));

  const resolveDefaultAccountId = (): string => {
    const saved = getLastUsedExpenseDefaults();
    if (saved && accounts.some((a) => a.id === saved.accountId)) return saved.accountId;
    return accounts.find((a) => a.isDefault)?.id ?? accounts[0]?.id ?? '';
  };

  const handleParse = async (event: FormEvent) => {
    event.preventDefault();
    const cleaned = text.trim();
    if (cleaned.length < 3) return;

    const result = await parseMutation.mutateAsync({
      text: cleaned,
      currency,
      referenceDate: new Date().toISOString().slice(0, 10),
    });

    setDraft(result);
    setSelectedAccountId(resolveDefaultAccountId());
    setSelectedCategoryId(
      result.suggestedCategoryId ??
        getLastUsedExpenseDefaults()?.categoryId ??
        expenseCategories[0]?.id ??
        '',
    );
  };

  const handleConfirm = async () => {
    if (!draft) return;
    const accountId = selectedAccountId || resolveDefaultAccountId();
    const categoryId = selectedCategoryId || expenseCategories[0]?.id || '';
    if (!accountId || !categoryId) {
      onEditDraft(draft);
      return;
    }

    await createMutation.mutateAsync({
      accountId,
      categoryId,
      subCategoryId: null,
      amount: draft.amountMinor,
      currency: draft.currency,
      date: new Date(draft.date),
      merchant: draft.merchant,
      notes: draft.notes,
      tags: [],
      paymentMethod: draft.paymentMethod,
      attachments: [],
      isRecurring: false,
      recurrenceRule: null,
      isSplit: false,
      groupExpenseId: null,
    });

    setDraft(null);
    setText('');
  };

  const busy = parseMutation.isPending || createMutation.isPending;

  return (
    <div className="glass-panel rounded-2xl p-4 space-y-3">
      <form onSubmit={handleParse} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="flex-1 min-w-0">
          <Input
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder='Smart Add — type e.g. "Swiggy 450 yesterday" or "Uber 320 card today"'
            leftSlot={<Wand2 className="h-4 w-4 text-accent" />}
            disabled={busy}
            aria-label="Smart Add expense sentence"
          />
        </div>
        <Button
          type="submit"
          variant="secondary"
          loading={parseMutation.isPending}
          disabled={text.trim().length < 3 || createMutation.isPending}
          rightIcon={<ArrowRight className="h-4 w-4" />}
          className="shrink-0 whitespace-nowrap"
        >
          Parse Expense
        </Button>
      </form>

      <AnimatePresence initial={false}>
        {draft ? (
          <motion.div
            variants={fadeUp}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="rounded-xl border border-line bg-surface-subtle/60 p-3.5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-semibold text-fg truncate">{draft.merchant}</p>
                <p className="text-xs text-fg-muted">
                  {formatDate(draft.date, { style: 'medium' })} ·{' '}
                  {PAYMENT_METHOD_META[draft.paymentMethod].label}
                  {draft.notes ? ` · ${draft.notes}` : ''}
                </p>
              </div>
              <AmountText
                amountMinor={draft.amountMinor}
                currency={draft.currency}
                kind="expense"
                showSign
                className="text-lg font-semibold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
              <Select
                value={selectedAccountId}
                onChange={(event) => setSelectedAccountId(event.target.value)}
                options={accounts.map((acc) => ({ value: acc.id, label: acc.name }))}
                placeholder="Select account"
                disabled={busy}
                aria-label="Account for parsed expense"
              />
              <Select
                value={selectedCategoryId}
                onChange={(event) => setSelectedCategoryId(event.target.value)}
                options={topCategories}
                placeholder="Select category"
                disabled={busy}
                aria-label="Category for parsed expense"
              />
              <div className="sm:col-span-2 flex flex-wrap items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setDraft(null)}
                  disabled={busy}
                  leftIcon={<X className="h-3.5 w-3.5" />}
                >
                  Dismiss
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    onEditDraft(draft);
                    setDraft(null);
                  }}
                  disabled={busy}
                  leftIcon={<Pencil className="h-3.5 w-3.5" />}
                >
                  Edit Full Form
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleConfirm}
                  loading={createMutation.isPending}
                  disabled={!selectedAccountId || !selectedCategoryId}
                  leftIcon={<Check className="h-3.5 w-3.5" />}
                >
                  Confirm & Save
                </Button>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
