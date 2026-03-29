'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Link2, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import {
  INCOME_LIMITS,
  INCOME_STATUS_META,
  INCOME_STATUSES,
  RECURRENCE_FREQUENCIES,
  RECURRENCE_FREQUENCY_LABELS,
} from '@/constants/income';
import type { AccountDTO } from '@/modules/accounts/schema';
import type { CategoryTreeNode, TagDTO } from '@/modules/categories/schema';
import { isDateWithinOneYearAhead } from '@/modules/income/calculations';
import {
  getLastUsedIncomeDefaults,
  useCreateIncomeMutation,
  useUpdateIncomeMutation,
} from '@/modules/income/hooks';
import type { IncomeAttachmentDTO, IncomeDTO } from '@/modules/income/schema';

const incomeFormSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(INCOME_LIMITS.MIN_TITLE_LENGTH, 'Enter at least 2 characters')
      .max(INCOME_LIMITS.MAX_TITLE_LENGTH),
    amount: z
      .number({ error: 'Enter a valid amount' })
      .int()
      .positive('Amount must be greater than zero'),
    accountId: z.string().min(1, 'Select destination account'),
    categoryId: z.string().min(1, 'Select income category'),
    date: z.date().refine((d) => isDateWithinOneYearAhead(d), {
      message: 'Date cannot be more than 1 year ahead',
    }),
    status: z.enum(INCOME_STATUSES),
    notes: z.string().trim().max(INCOME_LIMITS.MAX_NOTES_LENGTH),
    isRecurring: z.boolean(),
    frequency: z.enum(RECURRENCE_FREQUENCIES),
    interval: z.number().int().min(1).max(INCOME_LIMITS.MAX_RECURRENCE_INTERVAL),
    startDate: z.date(),
    endDate: z.date().nullable(),
  })
  .superRefine((values, ctx) => {
    if (values.isRecurring && values.endDate && values.endDate < values.startDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'End date must be on or after start date',
      });
    }
  });

type IncomeFormValues = z.infer<typeof incomeFormSchema>;

export interface IncomeFormModalProps {
  open: boolean;
  onClose: () => void;
  editingIncome: IncomeDTO | null;
  accounts: readonly AccountDTO[];
  incomeCategories: readonly CategoryTreeNode[];
  availableTags: readonly TagDTO[];
}

export function IncomeFormModal({
  open,
  onClose,
  editingIncome,
  accounts,
  incomeCategories,
  availableTags,
}: IncomeFormModalProps) {
  const createMutation = useCreateIncomeMutation();
  const updateMutation = useUpdateIncomeMutation();

  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [attachments, setAttachments] = useState<IncomeAttachmentDTO[]>([]);
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentError, setAttachmentError] = useState<string | null>(null);

  const flatCategories = useMemo(
    () =>
      incomeCategories.flatMap((parent) => [
        { id: parent.id, label: parent.name },
        ...parent.children.map((child) => ({
          id: child.id,
          label: `${parent.name} / ${child.name}`,
        })),
      ]),
    [incomeCategories],
  );

  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<IncomeFormValues>({
    resolver: zodResolver(incomeFormSchema),
    defaultValues: {
      title: '',
      amount: 0,
      accountId: '',
      categoryId: '',
      date: new Date(),
      status: 'received',
      notes: '',
      isRecurring: false,
      frequency: 'monthly',
      interval: 1,
      startDate: new Date(),
      endDate: null,
    },
  });

  useEffect(() => {
    if (!open) return;

    if (editingIncome) {
      reset({
        title: editingIncome.title,
        amount: editingIncome.amount,
        accountId: editingIncome.accountId,
        categoryId: editingIncome.categoryId,
        date: new Date(editingIncome.date),
        status: editingIncome.status,
        notes: editingIncome.notes,
        isRecurring: editingIncome.isRecurring,
        frequency: editingIncome.recurrenceRule?.frequency ?? 'monthly',
        interval: editingIncome.recurrenceRule?.interval ?? 1,
        startDate: editingIncome.recurrenceRule
          ? new Date(editingIncome.recurrenceRule.startDate)
          : new Date(editingIncome.date),
        endDate: editingIncome.recurrenceRule?.endDate
          ? new Date(editingIncome.recurrenceRule.endDate)
          : null,
      });
      return;
    }

    const saved = getLastUsedIncomeDefaults();
    const defaultAccountId =
      (saved && accounts.some((a) => a.id === saved.accountId) ? saved.accountId : null) ??
      accounts.find((a) => a.isDefault)?.id ??
      accounts[0]?.id ??
      '';
    const defaultCategoryId =
      (saved && flatCategories.some((c) => c.id === saved.categoryId)
        ? saved.categoryId
        : null) ??
      flatCategories[0]?.id ??
      '';

    reset({
      title: '',
      amount: 0,
      accountId: defaultAccountId,
      categoryId: defaultCategoryId,
      date: new Date(),
      status: 'received',
      notes: '',
      isRecurring: false,
      frequency: 'monthly',
      interval: 1,
      startDate: new Date(),
      endDate: null,
    });
  }, [open, editingIncome, accounts, flatCategories, reset]);

  const watchedAccountId = useWatch({ control, name: 'accountId' });
  const watchedIsRecurring = useWatch({ control, name: 'isRecurring' });
  const selectedAccount = accounts.find((a) => a.id === watchedAccountId) ?? accounts[0];
  const currency: CurrencyCode =
    editingIncome?.currency ?? selectedAccount?.currency ?? DEFAULT_CURRENCY;
  const busy = isSubmitting || createMutation.isPending || updateMutation.isPending;

  const activeTags = editingIncome && tags.length === 0 ? editingIncome.tags : tags;
  const activeAttachments =
    editingIncome && attachments.length === 0 ? editingIncome.attachments : attachments;

  const handleAddTag = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    const base = activeTags;
    if (base.length >= INCOME_LIMITS.MAX_TAGS || base.includes(clean)) return;
    setTags([...base, clean]);
    setTagInput('');
  };

  const handleRemoveTag = (target: string) => {
    setTags(activeTags.filter((t) => t !== target));
  };

  const handleAddAttachment = () => {
    setAttachmentError(null);
    const name = attachmentName.trim();
    const url = attachmentUrl.trim();
    if (!name || !url) {
      setAttachmentError('Provide both attachment label and https:// link');
      return;
    }
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        setAttachmentError('URL must start with https:// or http://');
        return;
      }
    } catch {
      setAttachmentError('Enter a valid URL');
      return;
    }
    if (activeAttachments.length >= INCOME_LIMITS.MAX_ATTACHMENTS) {
      setAttachmentError(`Maximum ${INCOME_LIMITS.MAX_ATTACHMENTS} attachments allowed`);
      return;
    }
    setAttachments([...activeAttachments, { name, url }]);
    setAttachmentName('');
    setAttachmentUrl('');
  };

  const handleClose = () => {
    setTags([]);
    setAttachments([]);
    setTagInput('');
    setAttachmentName('');
    setAttachmentUrl('');
    setAttachmentError(null);
    onClose();
  };

  const onSubmit = async (values: IncomeFormValues) => {
    const payload = {
      accountId: values.accountId,
      categoryId: values.categoryId,
      amount: values.amount,
      currency,
      date: values.date.toISOString(),
      title: values.title,
      notes: values.notes,
      tags: activeTags,
      attachments: activeAttachments,
      isRecurring: values.isRecurring,
      recurrenceRule: values.isRecurring
        ? {
            frequency: values.frequency,
            interval: values.interval,
            startDate: values.startDate.toISOString(),
            endDate: values.endDate ? values.endDate.toISOString() : null,
          }
        : null,
      status: values.status,
    };

    if (editingIncome) {
      await updateMutation.mutateAsync({ id: editingIncome.id, input: payload });
    } else {
      await createMutation.mutateAsync(payload);
    }

    handleClose();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={editingIncome ? `Edit "${editingIncome.title}"` : 'Add Income'}
      description="Account balance updates atomically when status is Received."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={handleClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="income-full-form" loading={busy}>
            {editingIncome ? 'Save Changes' : 'Record Income'}
          </Button>
        </>
      }
    >
      <form id="income-full-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={control}
            name="title"
            label="Source / Title"
            required
            render={({ field, hasError, id }) => (
              <Input
                {...field}
                id={id}
                placeholder="e.g. Monthly Salary, Consulting Retainer"
                hasError={hasError}
                disabled={busy}
              />
            )}
          />

          <FormField
            control={control}
            name="amount"
            label="Amount"
            required
            render={({ field, hasError, id }) => (
              <MoneyInput
                id={id}
                value={field.value > 0 ? field.value : null}
                onChange={(minor) => field.onChange(minor ?? 0)}
                currency={currency}
                hasError={hasError}
                disabled={busy}
              />
            )}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={control}
            name="accountId"
            label="Destination Account"
            required
            render={({ field, hasError, id }) => (
              <Select
                id={id}
                value={field.value}
                onChange={(event) => field.onChange(event.target.value)}
                options={accounts.map((acc) => ({
                  value: acc.id,
                  label: `${acc.name} (${acc.currency})`,
                }))}
                hasError={hasError}
                disabled={busy}
              />
            )}
          />

          <FormField
            control={control}
            name="categoryId"
            label="Income Category"
            required
            render={({ field, hasError, id }) => (
              <Select
                id={id}
                value={field.value}
                onChange={(event) => field.onChange(event.target.value)}
                options={flatCategories.map((cat) => ({
                  value: cat.id,
                  label: cat.label,
                }))}
                hasError={hasError}
                disabled={busy}
              />
            )}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={control}
            name="date"
            label="Date"
            hint="Up to 1 year ahead for scheduled inflows"
            required
            render={({ field, hasError }) => (
              <DatePicker
                value={field.value}
                onChange={(next) => field.onChange(next ?? new Date())}
                hasError={hasError}
                disabled={busy}
              />
            )}
          />

          <FormField
            control={control}
            name="status"
            label="Status"
            required
            render={({ field, hasError, id }) => (
              <Select
                id={id}
                value={field.value}
                onChange={(event) => field.onChange(event.target.value)}
                options={INCOME_STATUSES.map((status) => ({
                  value: status,
                  label: INCOME_STATUS_META[status].label,
                }))}
                hasError={hasError}
                disabled={busy}
              />
            )}
          />
        </div>

        {/* Recurring Toggle & Rule */}
        <div className="rounded-2xl border border-line bg-surface-subtle/50 p-4 space-y-3">
          <FormField
            control={control}
            name="isRecurring"
            render={({ field }) => (
              <Switch
                checked={field.value}
                onCheckedChange={field.onChange}
                label="Recurring income schedule"
                description="Automatically generate entries on schedule via cron"
                disabled={busy}
              />
            )}
          />

          {watchedIsRecurring ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-line">
              <FormField
                control={control}
                name="frequency"
                label="Frequency"
                render={({ field, id }) => (
                  <Select
                    id={id}
                    value={field.value}
                    onChange={(event) => field.onChange(event.target.value)}
                    options={RECURRENCE_FREQUENCIES.map((freq) => ({
                      value: freq,
                      label: RECURRENCE_FREQUENCY_LABELS[freq],
                    }))}
                    disabled={busy}
                  />
                )}
              />

              <FormField
                control={control}
                name="interval"
                label="Every N periods"
                render={({ field, hasError, id }) => (
                  <Input
                    id={id}
                    type="number"
                    min={1}
                    max={INCOME_LIMITS.MAX_RECURRENCE_INTERVAL}
                    value={String(field.value)}
                    onChange={(event) => field.onChange(Math.max(1, Number(event.target.value) || 1))}
                    hasError={hasError}
                    disabled={busy}
                  />
                )}
              />

              <FormField
                control={control}
                name="startDate"
                label="Start Date"
                render={({ field, hasError }) => (
                  <DatePicker
                    value={field.value}
                    onChange={(next) => field.onChange(next ?? new Date())}
                    hasError={hasError}
                    disabled={busy}
                  />
                )}
              />

              <FormField
                control={control}
                name="endDate"
                label="End Date (optional)"
                render={({ field, hasError }) => (
                  <DatePicker
                    value={field.value}
                    onChange={(next) => field.onChange(next)}
                    placeholder="No end date"
                    hasError={hasError}
                    disabled={busy}
                  />
                )}
              />
            </div>
          ) : null}
        </div>

        {/* Tags */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-fg-secondary block">Tags</label>
          <div className="flex items-center gap-2">
            <Input
              value={tagInput}
              onChange={(event) => setTagInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  handleAddTag(tagInput);
                }
              }}
              placeholder="Add tag and press Enter (e.g. bonus, client-a)"
              disabled={busy}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => handleAddTag(tagInput)}
              disabled={busy || !tagInput.trim()}
            >
              Add
            </Button>
          </div>

          {availableTags.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-fg-muted">
              <span>Quick pick:</span>
              {availableTags.slice(0, 6).map((tag) => (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => handleAddTag(tag.name)}
                  className="px-2 py-0.5 rounded-md bg-surface-subtle hover:text-fg text-fg-secondary transition-colors cursor-pointer"
                >
                  +{tag.name}
                </button>
              ))}
            </div>
          ) : null}

          {activeTags.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {activeTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handleRemoveTag(tag)}
                  className="inline-flex items-center gap-1 text-xs text-fg bg-surface-subtle border border-line rounded-lg px-2 py-1 hover:border-loss hover:text-loss transition-colors cursor-pointer"
                  title="Click to remove tag"
                >
                  <span>#{tag}</span>
                  <span aria-hidden="true">×</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Attachments */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-fg-secondary block">
            Attachments (Invoice / Payslip links)
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_1.4fr_auto] gap-2">
            <Input
              value={attachmentName}
              onChange={(event) => setAttachmentName(event.target.value)}
              placeholder="Label (e.g. April Payslip)"
              disabled={busy}
            />
            <Input
              value={attachmentUrl}
              onChange={(event) => setAttachmentUrl(event.target.value)}
              placeholder="https://drive.google.com/..."
              leftSlot={<Link2 className="h-3.5 w-3.5" />}
              disabled={busy}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleAddAttachment}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              disabled={busy}
            >
              Link
            </Button>
          </div>
          {attachmentError ? <p className="text-xs text-loss">{attachmentError}</p> : null}

          {activeAttachments.length > 0 ? (
            <ul className="space-y-1.5 pt-1">
              {activeAttachments.map((att, idx) => (
                <li
                  key={`${att.url}-${idx}`}
                  className="flex items-center justify-between gap-2 text-xs rounded-lg bg-surface-subtle px-3 py-2 border border-line"
                >
                  <a
                    href={att.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent hover:underline truncate"
                  >
                    {att.name}
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      setAttachments(activeAttachments.filter((_, i) => i !== idx))
                    }
                    aria-label={`Remove ${att.name}`}
                    className="text-fg-muted hover:text-loss cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <FormField
          control={control}
          name="notes"
          label="Notes"
          render={({ field, hasError, id }) => (
            <Textarea
              {...field}
              id={id}
              rows={2}
              placeholder="Optional reference number, TDS details, or remarks..."
              hasError={hasError}
              disabled={busy}
            />
          )}
        />
      </form>
    </Modal>
  );
}
