'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/common/form-field';
import { ImageGallery, MediaUploader } from '@/components/media';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { DEFAULT_CURRENCY, type CurrencyCode } from '@/constants/currencies';
import {
  EXPENSE_LIMITS,
  PAYMENT_METHOD_META,
  PAYMENT_METHODS,
  type PaymentMethod,
} from '@/constants/expenses';
import { RECURRENCE_FREQUENCIES, RECURRENCE_FREQUENCY_LABELS } from '@/constants/income';
import { useDebounce } from '@/hooks/use-debounce';
import type { AccountDTO } from '@/modules/accounts/schema';
import type { CategoryTreeNode, TagDTO } from '@/modules/categories/schema';
import {
  getLastUsedExpenseDefaults,
  useCreateExpenseMutation,
  useMerchantCategorySuggestionQuery,
  useUpdateExpenseMutation,
} from '@/modules/expenses/hooks';
import type {
  ExpenseAttachmentDTO,
  ExpenseDTO,
  SmartParsedExpenseDTO,
} from '@/modules/expenses/schema';
import type { MediaAssetDTO } from '@/modules/media/schema';

const expenseFormSchema = z.object({
  merchant: z
    .string()
    .trim()
    .min(1, 'Merchant is required')
    .max(EXPENSE_LIMITS.MAX_MERCHANT_LENGTH),
  amount: z.number().int().positive('Amount must be greater than zero'),
  accountId: z.string().min(1, 'Select an account'),
  categoryId: z.string().min(1, 'Select a category'),
  subCategoryId: z.string(),
  date: z.date(),
  paymentMethod: z.enum(PAYMENT_METHODS),
  notes: z.string().max(EXPENSE_LIMITS.MAX_NOTES_LENGTH),
  isSplit: z.boolean(),
  isRecurring: z.boolean(),
  frequency: z.enum(RECURRENCE_FREQUENCIES),
  interval: z.number().int().min(1).max(365),
  startDate: z.date(),
  endDate: z.date().nullable(),
});

type ExpenseFormValues = z.infer<typeof expenseFormSchema>;

export interface ExpenseFormModalProps {
  open: boolean;
  onClose: () => void;
  editingExpense: ExpenseDTO | null;
  smartDraft?: SmartParsedExpenseDTO | null;
  defaultRecurring?: boolean;
  accounts: readonly AccountDTO[];
  expenseCategories: readonly CategoryTreeNode[];
  availableTags: readonly TagDTO[];
}

export function ExpenseFormModal(props: ExpenseFormModalProps) {
  if (!props.open) {
    return null;
  }

  const formKey = props.editingExpense
    ? `edit:${props.editingExpense.id}:${props.editingExpense.updatedAt}`
    : props.smartDraft
      ? `smart:${props.smartDraft.merchant}:${props.smartDraft.amountMinor}:${props.smartDraft.date}`
      : `new:${props.defaultRecurring ? 'rec' : 'std'}`;

  return <ExpenseFormModalInner key={formKey} {...props} />;
}

function buildInitialExpenseValues(
  editingExpense: ExpenseDTO | null,
  smartDraft: SmartParsedExpenseDTO | null,
  defaultRecurring: boolean,
  accounts: readonly AccountDTO[],
  expenseCategories: readonly CategoryTreeNode[],
): ExpenseFormValues {
  if (editingExpense) {
    return {
      merchant: editingExpense.merchant,
      amount: editingExpense.amount,
      accountId: editingExpense.accountId,
      categoryId: editingExpense.categoryId,
      subCategoryId: editingExpense.subCategoryId ?? '',
      date: new Date(editingExpense.date),
      paymentMethod: editingExpense.paymentMethod,
      notes: editingExpense.notes,
      isSplit: editingExpense.isSplit,
      isRecurring: editingExpense.isRecurring,
      frequency: editingExpense.recurrenceRule?.frequency ?? 'monthly',
      interval: editingExpense.recurrenceRule?.interval ?? 1,
      startDate: editingExpense.recurrenceRule
        ? new Date(editingExpense.recurrenceRule.startDate)
        : new Date(editingExpense.date),
      endDate: editingExpense.recurrenceRule?.endDate
        ? new Date(editingExpense.recurrenceRule.endDate)
        : null,
    };
  }

  const saved = getLastUsedExpenseDefaults();
  const defaultAccountId =
    (saved && accounts.some((a) => a.id === saved.accountId) ? saved.accountId : null) ??
    accounts.find((a) => a.isDefault)?.id ??
    accounts[0]?.id ??
    '';
  const defaultCategoryId =
    smartDraft?.suggestedCategoryId ??
    (saved && expenseCategories.some((c) => c.id === saved.categoryId)
      ? saved.categoryId
      : null) ??
    expenseCategories[0]?.id ??
    '';

  const fallbackMethod: PaymentMethod =
    smartDraft?.paymentMethod ??
    (saved && (PAYMENT_METHODS as readonly string[]).includes(saved.paymentMethod)
      ? (saved.paymentMethod as PaymentMethod)
      : 'upi');

  const baseDate = smartDraft ? new Date(smartDraft.date) : new Date();

  return {
    merchant: smartDraft?.merchant ?? '',
    amount: smartDraft?.amountMinor ?? 0,
    accountId: defaultAccountId,
    categoryId: defaultCategoryId,
    subCategoryId: '',
    date: baseDate,
    paymentMethod: fallbackMethod,
    notes: smartDraft?.notes ?? '',
    isSplit: false,
    isRecurring: defaultRecurring,
    frequency: 'monthly',
    interval: 1,
    startDate: baseDate,
    endDate: null,
  };
}

function ExpenseFormModalInner({
  open,
  onClose,
  editingExpense,
  smartDraft = null,
  defaultRecurring = false,
  accounts,
  expenseCategories,
  availableTags,
}: ExpenseFormModalProps) {
  const createMutation = useCreateExpenseMutation();
  const updateMutation = useUpdateExpenseMutation();

  const [tags, setTags] = useState<string[]>(() => editingExpense?.tags ?? []);
  const [tagInput, setTagInput] = useState('');
  const [attachments, setAttachments] = useState<ExpenseAttachmentDTO[]>(
    () => editingExpense?.attachments ?? [],
  );
  const [categoryTouched, setCategoryTouched] = useState(() => Boolean(editingExpense));

  const {
    control,
    handleSubmit,
    setValue,
    formState: { isSubmitting },
  } = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseFormSchema),
    defaultValues: buildInitialExpenseValues(
      editingExpense,
      smartDraft,
      defaultRecurring,
      accounts,
      expenseCategories,
    ),
  });

  const watchedMerchant = useWatch({ control, name: 'merchant' }) ?? '';
  const watchedAccountId = useWatch({ control, name: 'accountId' });
  const watchedCategoryId = useWatch({ control, name: 'categoryId' });
  const watchedIsRecurring = useWatch({ control, name: 'isRecurring' });

  const debouncedMerchant = useDebounce(watchedMerchant, 350);
  const suggestionQuery = useMerchantCategorySuggestionQuery(
    debouncedMerchant,
    open && !editingExpense && !categoryTouched,
  );

  const suggestedCategory = suggestionQuery.data?.categoryId ? suggestionQuery.data : null;

  const selectedAccount = accounts.find((a) => a.id === watchedAccountId) ?? accounts[0];
  const currency: CurrencyCode =
    editingExpense?.currency ?? selectedAccount?.currency ?? DEFAULT_CURRENCY;

  const selectedParentCategory = useMemo(
    () => expenseCategories.find((c) => c.id === watchedCategoryId) ?? null,
    [expenseCategories, watchedCategoryId],
  );
  const subCategories = selectedParentCategory?.children ?? [];

  const busy =
    isSubmitting ||
    createMutation.isPending ||
    updateMutation.isPending;

  const handleAddTag = () => {
    const cleaned = tagInput.trim();
    if (!cleaned || tags.includes(cleaned) || tags.length >= EXPENSE_LIMITS.MAX_TAGS) return;
    setTags((prev) => [...prev, cleaned]);
    setTagInput('');
  };

  const handleMediaUploaded = (asset: MediaAssetDTO) => {
    if (attachments.length >= EXPENSE_LIMITS.MAX_ATTACHMENTS) return;
    setAttachments((prev) => [
      ...prev,
      {
        name: asset.originalName,
        url: asset.deliveryUrl,
        mimeType: asset.mimeType,
        sizeBytes: asset.bytes,
        mediaId: asset.id,
        publicId: asset.publicId,
        thumbnailUrl: asset.thumbnailUrl ?? undefined,
      },
    ]);
  };

  const onSubmit = async (values: ExpenseFormValues) => {
    const payload = {
      accountId: values.accountId,
      categoryId: values.categoryId,
      subCategoryId: values.subCategoryId || null,
      amount: values.amount,
      currency,
      date: values.date,
      merchant: values.merchant.trim(),
      notes: values.notes.trim(),
      tags,
      paymentMethod: values.paymentMethod,
      attachments,
      isSplit: values.isSplit,
      groupExpenseId: editingExpense?.groupExpenseId ?? null,
      isRecurring: values.isRecurring,
      recurrenceRule: values.isRecurring
        ? {
            frequency: values.frequency,
            interval: values.interval,
            startDate: values.startDate,
            endDate: values.endDate,
          }
        : null,
    };

    if (editingExpense) {
      await updateMutation.mutateAsync({ id: editingExpense.id, input: payload });
    } else {
      await createMutation.mutateAsync(payload);
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingExpense ? 'Edit Expense' : 'Record Expense'}
      description="Account balance (and credit card utilization) updates atomically on save."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="expense-form" loading={busy}>
            {editingExpense ? 'Save Changes' : 'Save Expense'}
          </Button>
        </>
      }
    >
      <form id="expense-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={control}
            name="merchant"
            label="Merchant / Payee"
            required
            render={({ field, hasError, id }) => (
              <Input
                {...field}
                id={id}
                placeholder="e.g. Swiggy, Zepto, Shell Fuel"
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
                value={field.value || null}
                onChange={(minor) => field.onChange(minor ?? 0)}
                currency={currency}
                hasError={hasError}
                disabled={busy}
              />
            )}
          />
        </div>

        {suggestedCategory && suggestedCategory.categoryId !== watchedCategoryId ? (
          <div className="rounded-xl border border-accent/30 bg-accent-soft/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-fg">
              <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              Past transactions for <strong>{watchedMerchant.trim()}</strong> used{' '}
              <strong>{suggestedCategory.categoryName}</strong>
            </span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                setCategoryTouched(true);
                setValue('categoryId', suggestedCategory.categoryId!, { shouldDirty: true });
                setValue('subCategoryId', suggestedCategory.subCategoryId ?? '', {
                  shouldDirty: true,
                });
              }}
            >
              Apply Category
            </Button>
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <FormField
            control={control}
            name="accountId"
            label="Account"
            required
            render={({ field, hasError, id }) => (
              <Select
                id={id}
                value={field.value}
                onChange={(event) => field.onChange(event.target.value)}
                options={accounts.map((acc) => ({ value: acc.id, label: acc.name }))}
                placeholder="Select account"
                hasError={hasError}
                disabled={busy}
              />
            )}
          />

          <FormField
            control={control}
            name="categoryId"
            label="Category"
            required
            render={({ field, hasError, id }) => (
              <Select
                id={id}
                value={field.value}
                onChange={(event) => {
                  setCategoryTouched(true);
                  field.onChange(event.target.value);
                  setValue('subCategoryId', '');
                }}
                options={expenseCategories.map((c) => ({ value: c.id, label: c.name }))}
                placeholder="Select category"
                hasError={hasError}
                disabled={busy}
              />
            )}
          />

          <FormField
            control={control}
            name="paymentMethod"
            label="Payment Method"
            required
            render={({ field, hasError, id }) => (
              <Select
                id={id}
                value={field.value}
                onChange={(event) => field.onChange(event.target.value)}
                options={PAYMENT_METHODS.map((method) => ({
                  value: method,
                  label: PAYMENT_METHOD_META[method].label,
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
            hint="Up to 1 year ahead for scheduled bills"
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

          {subCategories.length > 0 ? (
            <FormField
              control={control}
              name="subCategoryId"
              label="Subcategory (optional)"
              render={({ field, hasError, id }) => (
                <Select
                  id={id}
                  value={field.value}
                  onChange={(event) => field.onChange(event.target.value)}
                  options={[
                    { value: '', label: 'None' },
                    ...subCategories.map((sub) => ({ value: sub.id, label: sub.name })),
                  ]}
                  hasError={hasError}
                  disabled={busy}
                />
              )}
            />
          ) : (
            <div className="flex items-end pb-1">
              <FormField
                control={control}
                name="isSplit"
                render={({ field }) => (
                  <Checkbox
                    checked={field.value}
                    onChange={(event) => field.onChange(event.target.checked)}
                    label="Mark as split expense"
                    disabled={busy}
                  />
                )}
              />
            </div>
          )}
        </div>

        {subCategories.length > 0 ? (
          <FormField
            control={control}
            name="isSplit"
            render={({ field }) => (
              <Checkbox
                checked={field.value}
                onChange={(event) => field.onChange(event.target.checked)}
                label="Mark as split expense"
                disabled={busy}
              />
            )}
          />
        ) : null}

        {/* Recurring / Subscription Schedule */}
        <div className="rounded-2xl border border-line bg-surface-subtle/40 p-4 space-y-3">
          <FormField
            control={control}
            name="isRecurring"
            render={({ field }) => (
              <Switch
                checked={field.value}
                onCheckedChange={field.onChange}
                label="Recurring expense / subscription"
                description="Tracks next due date, monthly subscription total, and auto-logs via cron"
                disabled={busy}
              />
            )}
          />

          {watchedIsRecurring ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-line">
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
                label="Every (interval)"
                render={({ field, id }) => (
                  <Input
                    id={id}
                    type="number"
                    min={1}
                    max={365}
                    value={String(field.value)}
                    onChange={(event) => field.onChange(Math.max(1, Number(event.target.value) || 1))}
                    disabled={busy}
                  />
                )}
              />
              <FormField
                control={control}
                name="endDate"
                label="End date (optional)"
                render={({ field }) => (
                  <DatePicker
                    value={field.value}
                    onChange={(next) => field.onChange(next ?? null)}
                    disabled={busy}
                  />
                )}
              />
            </div>
          ) : null}
        </div>

        {/* Receipt Upload */}
        <div className="space-y-3">
          <MediaUploader
            kind="receipt"
            label="Receipt image or PDF (optional)"
            helperText="JPG, PNG, WebP, or PDF up to 10 MB • Camera capture supported"
            allowCamera
            linkedEntity={
              editingExpense
                ? { entityType: 'expense', entityId: editingExpense.id }
                : undefined
            }
            onUploaded={handleMediaUploaded}
            disabled={busy || attachments.length >= EXPENSE_LIMITS.MAX_ATTACHMENTS}
          />
          {attachments.length > 0 ? (
            <ImageGallery
              compact
              items={attachments.map((att, idx) => ({
                id: `${att.mediaId ?? att.name}-${idx}`,
                title: att.name,
                url: att.url,
                thumbnailUrl: att.thumbnailUrl,
                mediaId: att.mediaId,
                mimeType: att.mimeType,
                bytes: att.sizeBytes,
              }))}
              onRemove={(itemId) => {
                const index = attachments.findIndex(
                  (att, idx) => `${att.mediaId ?? att.name}-${idx}` === itemId,
                );
                if (index >= 0) {
                  setAttachments((prev) => prev.filter((_, i) => i !== index));
                }
              }}
            />
          ) : null}
        </div>

        {/* Tags */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-fg-secondary">Tags</p>
          <div className="flex items-center gap-2">
            <Input
              value={tagInput}
              onChange={(event) => setTagInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  handleAddTag();
                }
              }}
              placeholder="Add tag (e.g. Goa-Trip, Work)"
              disabled={busy}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleAddTag}
              disabled={busy || !tagInput.trim()}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              Add
            </Button>
          </div>
          {availableTags.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
              <span>Quick add:</span>
              {availableTags.slice(0, 6).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    if (!tags.includes(t.name) && tags.length < EXPENSE_LIMITS.MAX_TAGS) {
                      setTags((prev) => [...prev, t.name]);
                    }
                  }}
                  className="text-fg-secondary hover:text-accent transition-colors cursor-pointer"
                >
                  #{t.name}
                </button>
              ))}
            </div>
          ) : null}
          {tags.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setTags((prev) => prev.filter((item) => item !== tag))}
                  className="inline-flex items-center gap-1 rounded-md bg-surface-subtle px-2 py-1 text-fg hover:text-loss cursor-pointer"
                >
                  #{tag} ×
                </button>
              ))}
            </div>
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
              placeholder="Optional bill reference, warranty note, or split details"
              hasError={hasError}
              disabled={busy}
            />
          )}
        />
      </form>
    </Modal>
  );
}
