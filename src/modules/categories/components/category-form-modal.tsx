'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/common/form-field';
import { IconColorPicker } from '@/components/common/icon-color-picker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import {
  CATEGORY_COLOR_KEYS,
  CATEGORY_ICON_KEYS,
  CATEGORY_LIMITS,
  type CategoryType,
} from '@/constants/categories';
import {
  useCreateCategoryMutation,
  useUpdateCategoryMutation,
} from '@/modules/categories/hooks';
import type { CategoryTreeNode } from '@/modules/categories/schema';
import { useCurrency } from '@/providers/currency-provider';

const categoryFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(CATEGORY_LIMITS.MIN_NAME_LENGTH, 'Enter at least 2 characters')
    .max(CATEGORY_LIMITS.MAX_NAME_LENGTH, 'Maximum 48 characters'),
  type: z.enum(['income', 'expense']),
  parentId: z.string(),
  budget: z.number().int().nonnegative().nullable(),
  icon: z.enum(CATEGORY_ICON_KEYS),
  color: z.enum(CATEGORY_COLOR_KEYS),
});

type CategoryFormValues = z.infer<typeof categoryFormSchema>;

export interface CategoryFormModalProps {
  open: boolean;
  onClose: () => void;
  defaultType: CategoryType;
  editingCategory: CategoryTreeNode | null;
  presetParent: CategoryTreeNode | null;
  rootCategories: readonly CategoryTreeNode[];
}

export function CategoryFormModal({
  open,
  onClose,
  defaultType,
  editingCategory,
  presetParent,
  rootCategories,
}: CategoryFormModalProps) {
  const { currency } = useCurrency();
  const createMutation = useCreateCategoryMutation();
  const updateMutation = useUpdateCategoryMutation();

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { isSubmitting },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: {
      name: '',
      type: defaultType,
      parentId: '',
      budget: null,
      icon: 'folder',
      color: 'sky',
    },
  });

  useEffect(() => {
    if (!open) return;
    if (editingCategory) {
      reset({
        name: editingCategory.name,
        type: editingCategory.type,
        parentId: editingCategory.parentId ?? '',
        budget: editingCategory.budget,
        icon: editingCategory.icon,
        color: editingCategory.color,
      });
    } else if (presetParent) {
      reset({
        name: '',
        type: presetParent.type,
        parentId: presetParent.id,
        budget: null,
        icon: presetParent.icon,
        color: presetParent.color,
      });
    } else {
      reset({
        name: '',
        type: defaultType,
        parentId: '',
        budget: null,
        icon: defaultType === 'income' ? 'briefcase' : 'folder',
        color: defaultType === 'income' ? 'emerald' : 'sky',
      });
    }
  }, [open, editingCategory, presetParent, defaultType, reset]);

  const watchedName = useWatch({ control, name: 'name' });
  const watchedType = useWatch({ control, name: 'type' });
  const watchedIcon = useWatch({ control, name: 'icon' });
  const watchedColor = useWatch({ control, name: 'color' });

  const hasChildren = Boolean(editingCategory && editingCategory.children.length > 0);
  const busy = isSubmitting || createMutation.isPending || updateMutation.isPending;

  const parentOptions = useMemo(() => {
    const eligible = rootCategories.filter(
      (root) =>
        root.type === watchedType &&
        root.depth === 1 &&
        !root.isArchived &&
        root.id !== editingCategory?.id,
    );
    return [
      { value: '', label: 'None (Top-level category)' },
      ...eligible.map((item) => ({ value: item.id, label: item.name })),
    ];
  }, [rootCategories, watchedType, editingCategory?.id]);

  const onSubmit = async (values: CategoryFormValues) => {
    const parentId = values.parentId ? values.parentId : null;
    if (editingCategory) {
      await updateMutation.mutateAsync({
        id: editingCategory.id,
        input: {
          name: values.name,
          icon: values.icon,
          color: values.color,
          parentId,
          budget: values.budget,
        },
      });
    } else {
      await createMutation.mutateAsync({
        name: values.name,
        type: values.type,
        icon: values.icon,
        color: values.color,
        parentId,
        budget: values.budget,
      });
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        editingCategory
          ? `Edit ${editingCategory.name}`
          : presetParent
            ? `New Subcategory in ${presetParent.name}`
            : 'New Category'
      }
      description="Categories support up to 2 levels with optional monthly budgets."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="category-form" loading={busy}>
            {editingCategory ? 'Save Changes' : 'Create Category'}
          </Button>
        </>
      }
    >
      <form id="category-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={control}
            name="name"
            label="Category name"
            required
            render={({ field, hasError, id }) => (
              <Input
                {...field}
                id={id}
                placeholder="e.g. Dining Out, Broadband"
                hasError={hasError}
                disabled={busy}
              />
            )}
          />

          <FormField
            control={control}
            name="type"
            label="Type"
            required
            render={({ field, hasError, id }) => (
              <Select
                id={id}
                value={field.value}
                onChange={(event) => {
                  field.onChange(event.target.value);
                  setValue('parentId', '');
                }}
                options={[
                  { value: 'expense', label: 'Expense' },
                  { value: 'income', label: 'Income' },
                ]}
                hasError={hasError}
                disabled={busy || Boolean(editingCategory) || Boolean(presetParent)}
              />
            )}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            control={control}
            name="parentId"
            label="Parent category"
            hint={
              hasChildren
                ? 'Cannot nest a category that already has subcategories'
                : 'Optional (max 2 levels)'
            }
            render={({ field, hasError, id }) => (
              <Select
                id={id}
                value={field.value}
                onChange={(event) => field.onChange(event.target.value)}
                options={parentOptions}
                hasError={hasError}
                disabled={busy || hasChildren}
              />
            )}
          />

          <FormField
            control={control}
            name="budget"
            label="Monthly budget"
            hint="Leave blank for unbudgeted"
            render={({ field, hasError, id }) => (
              <MoneyInput
                id={id}
                value={field.value}
                onChange={(minor) => field.onChange(minor)}
                currency={currency}
                hasError={hasError}
                disabled={busy}
              />
            )}
          />
        </div>

        <IconColorPicker
          icon={watchedIcon}
          color={watchedColor}
          onIconChange={(nextIcon) => setValue('icon', nextIcon, { shouldDirty: true })}
          onColorChange={(nextColor) => setValue('color', nextColor, { shouldDirty: true })}
          disabled={busy}
          previewLabel={watchedName.trim() || 'Category preview'}
        />
      </form>
    </Modal>
  );
}
