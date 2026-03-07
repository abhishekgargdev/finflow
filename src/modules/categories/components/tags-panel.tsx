'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Hash, Pencil, Plus, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { FormField } from '@/components/common/form-field';
import { ColorPicker } from '@/components/common/icon-color-picker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { getCategoryColorOption } from '@/constants/categories';
import { stagger, staggerItem } from '@/lib/motion';
import { cn } from '@/lib/utils';
import {
  useCreateTagMutation,
  useDeleteTagMutation,
  useTagsQuery,
  useUpdateTagMutation,
} from '@/modules/categories/hooks';
import { z } from 'zod';
import {
  categoryColorSchema,
  type CreateTagInput,
  type TagDTO,
} from '@/modules/categories/schema';

const tagFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Tag must be at least 2 characters')
    .max(32, 'Tag must be at most 32 characters'),
  color: categoryColorSchema,
});

export interface TagsPanelProps {
  search: string;
}

export function TagsPanel({ search }: TagsPanelProps) {
  const tagsQuery = useTagsQuery(search);
  const createMutation = useCreateTagMutation();
  const updateMutation = useUpdateTagMutation();
  const deleteMutation = useDeleteTagMutation();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTag, setEditingTag] = useState<TagDTO | null>(null);
  const [deletingTag, setDeletingTag] = useState<TagDTO | null>(null);

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { isSubmitting },
  } = useForm<CreateTagInput>({
    resolver: zodResolver(tagFormSchema),
    defaultValues: { name: '', color: 'sky' },
  });

  const watchedColor = useWatch({ control, name: 'color' });
  const busy = isSubmitting || createMutation.isPending || updateMutation.isPending;

  const openCreate = () => {
    setEditingTag(null);
    reset({ name: '', color: 'sky' });
    setModalOpen(true);
  };

  const openEdit = (tag: TagDTO) => {
    setEditingTag(tag);
    reset({ name: tag.name, color: tag.color });
    setModalOpen(true);
  };

  const onSubmit = async (values: CreateTagInput) => {
    if (editingTag) {
      await updateMutation.mutateAsync({ id: editingTag.id, input: values });
    } else {
      await createMutation.mutateAsync(values);
    }
    setModalOpen(false);
  };

  if (tagsQuery.isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 8 }).map((_, idx) => (
          <Skeleton key={idx} className="h-20 w-full rounded-2xl" />
        ))}
      </div>
    );
  }

  if (tagsQuery.isError) {
    return (
      <ErrorState
        title="Could not load tags"
        message={tagsQuery.error.message}
        onRetry={() => tagsQuery.refetch()}
      />
    );
  }

  const tags = tagsQuery.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-fg-secondary">
          Cross-cutting labels for trips, tax deductions, reimbursable work expenses, or festivals.
        </p>
        <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
          New Tag
        </Button>
      </div>

      {tags.length === 0 ? (
        <EmptyState
          illustration={search ? 'searchNotFound' : 'category'}
          illustrationTone="accent"
          title={search ? 'No tags match your search' : 'No tags created yet'}
          description="Create reusable tags like Tax-80C, Goa-Trip, or Reimbursable to slice spending across multiple categories."
          actionLabel="Create First Tag"
          onAction={openCreate}
        />
      ) : (
        <motion.div
          variants={stagger}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
        >
          {tags.map((tag) => {
            const colorOption = getCategoryColorOption(tag.color);
            return (
              <motion.div
                key={tag.id}
                variants={staggerItem}
                className="glass-panel rounded-2xl p-4 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={cn(
                      'h-9 w-9 rounded-xl flex items-center justify-center shrink-0',
                      colorOption.softBgClass,
                      colorOption.textClass,
                    )}
                  >
                    <Hash className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-fg truncate">{tag.name}</p>
                    <p className="text-xs text-fg-muted">{colorOption.label}</p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(tag)}
                    aria-label={`Edit tag ${tag.name}`}
                    className="h-8 w-8 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingTag(tag)}
                    aria-label={`Delete tag ${tag.name}`}
                    className="h-8 w-8 rounded-lg flex items-center justify-center text-fg-muted hover:text-loss hover:bg-loss-soft transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTag ? `Edit #${editingTag.name}` : 'Create Tag'}
        description="Tag names are unique per workspace and color-coded for fast scanning."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" form="tag-form" loading={busy}>
              {editingTag ? 'Save Tag' : 'Create Tag'}
            </Button>
          </>
        }
      >
        <form id="tag-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <FormField
            control={control}
            name="name"
            label="Tag name"
            required
            render={({ field, hasError, id }) => (
              <Input
                {...field}
                id={id}
                placeholder="e.g. Tax-80C, Reimbursable"
                hasError={hasError}
                disabled={busy}
              />
            )}
          />

          <ColorPicker
            value={watchedColor}
            onChange={(nextColor) => setValue('color', nextColor, { shouldDirty: true })}
            disabled={busy}
            label="Tag color"
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingTag)}
        onClose={() => setDeletingTag(null)}
        title={deletingTag ? `Delete #${deletingTag.name}?` : 'Delete tag?'}
        description="The tag will be detached from any linked transactions while keeping all transaction records intact."
        confirmLabel="Delete Tag"
        variant="danger"
        loading={deleteMutation.isPending}
        onConfirm={async () => {
          if (!deletingTag) return;
          await deleteMutation.mutateAsync(deletingTag.id);
          setDeletingTag(null);
        }}
      />
    </div>
  );
}
