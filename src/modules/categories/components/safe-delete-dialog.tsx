'use client';

import { Archive, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { HttpClientError } from '@/lib/http';
import { useDeleteCategoryMutation } from '@/modules/categories/hooks';
import type { CategoryTreeNode } from '@/modules/categories/schema';

export interface SafeDeleteCategoryDialogProps {
  category: CategoryTreeNode | null;
  allNodes: readonly CategoryTreeNode[];
  onClose: () => void;
}

interface ConflictDetails {
  categoryId: string;
  transactionCount: number;
  childCount: number;
}

export function SafeDeleteCategoryDialog({
  category,
  allNodes,
  onClose,
}: SafeDeleteCategoryDialogProps) {
  const deleteMutation = useDeleteCategoryMutation();
  const [conflict, setConflict] = useState<ConflictDetails | null>(null);
  const [reassignId, setReassignId] = useState('');

  const activeConflict = conflict && category && conflict.categoryId === category.id ? conflict : null;

  const replacementOptions = useMemo(() => {
    if (!category) return [];
    const hasChildren = category.children.length > 0 || (activeConflict?.childCount ?? 0) > 0;
    const flat: CategoryTreeNode[] = [];
    for (const root of allNodes) {
      flat.push(root);
      for (const child of root.children) flat.push(child);
    }

    return flat
      .filter((candidate) => {
        if (candidate.id === category.id) return false;
        if (candidate.isArchived) return false;
        if (candidate.type !== category.type) return false;
        if (candidate.parentId === category.id) return false;
        if (hasChildren && candidate.depth !== 1) return false;
        return true;
      })
      .map((item) => ({
        value: item.id,
        label: item.depth === 2 ? `↳ ${item.name}` : item.name,
      }));
  }, [category, allNodes, activeConflict?.childCount]);

  if (!category) return null;

  const handleClose = () => {
    setConflict(null);
    setReassignId('');
    onClose();
  };

  const hasKnownUsage =
    category.metrics.transactionCount > 0 ||
    category.children.length > 0 ||
    activeConflict !== null;
  const effectiveReassignId = replacementOptions.some((opt) => opt.value === reassignId)
    ? reassignId
    : (replacementOptions[0]?.value ?? '');

  if (!hasKnownUsage) {
    return (
      <ConfirmDialog
        open
        onClose={handleClose}
        title={`Delete "${category.name}"?`}
        description="This category has no transactions this month. If historical transactions exist, you will be prompted to reassign or archive it safely."
        confirmLabel="Delete Category"
        variant="danger"
        loading={deleteMutation.isPending}
        onConfirm={async () => {
          try {
            await deleteMutation.mutateAsync({ id: category.id, name: category.name });
            handleClose();
          } catch (error) {
            if (
              error instanceof HttpClientError &&
              error.status === 409 &&
              error.details?.requiresAction === 'reassign_or_archive'
            ) {
              setConflict({
                categoryId: category.id,
                transactionCount: Number(error.details.transactionCount ?? 0),
                childCount: Number(error.details.childCount ?? 0),
              });
            }
          }
        }}
      />
    );
  }

  const txCount = activeConflict?.transactionCount ?? category.metrics.transactionCount;
  const subCount = activeConflict?.childCount ?? category.children.length;

  return (
    <Modal
      open
      onClose={handleClose}
      title={`Safe Delete "${category.name}"`}
      description="Categories with linked transactions or subcategories must be reassigned or archived so financial history stays intact."
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={handleClose} disabled={deleteMutation.isPending}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            loading={deleteMutation.isPending}
            leftIcon={<Archive className="h-4 w-4" />}
            onClick={async () => {
              await deleteMutation.mutateAsync({
                id: category.id,
                name: category.name,
                archiveOnly: true,
              });
              handleClose();
            }}
          >
            Archive Instead
          </Button>
          <Button
            variant="danger"
            loading={deleteMutation.isPending}
            disabled={!effectiveReassignId}
            leftIcon={<Trash2 className="h-4 w-4" />}
            onClick={async () => {
              if (!effectiveReassignId) return;
              await deleteMutation.mutateAsync({
                id: category.id,
                name: category.name,
                reassignToCategoryId: effectiveReassignId,
              });
              handleClose();
            }}
          >
            Reassign &amp; Delete
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-fg-secondary rounded-xl border border-line bg-surface-subtle/60 p-3 leading-relaxed">
          Linked records detected:{' '}
          <strong className="text-fg tabular-nums">{txCount}</strong> transaction(s) and{' '}
          <strong className="text-fg tabular-nums">{subCount}</strong> subcategory(s).
        </p>

        <div className="space-y-1.5">
          <label htmlFor="safe-delete-target" className="block text-sm font-medium text-fg">
            Reassign all linked records to
          </label>
          <Select
            id="safe-delete-target"
            value={effectiveReassignId}
            onChange={(event) => setReassignId(event.target.value)}
            options={
              replacementOptions.length > 0
                ? replacementOptions
                : [{ value: '', label: 'No eligible replacement — archive instead' }]
            }
            disabled={deleteMutation.isPending || replacementOptions.length === 0}
          />
        </div>
      </div>
    </Modal>
  );
}
