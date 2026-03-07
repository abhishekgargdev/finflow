'use client';

import { ArrowRight, GitMerge } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { useMergeCategoriesMutation } from '@/modules/categories/hooks';
import type { CategoryTreeNode } from '@/modules/categories/schema';

export interface MergeCategoryModalProps {
  open: boolean;
  onClose: () => void;
  presetSource: CategoryTreeNode | null;
  categories: readonly CategoryTreeNode[];
}

function flattenNodes(nodes: readonly CategoryTreeNode[]): CategoryTreeNode[] {
  const flat: CategoryTreeNode[] = [];
  for (const node of nodes) {
    flat.push(node);
    for (const child of node.children) {
      flat.push(child);
    }
  }
  return flat;
}

export function MergeCategoryModal({
  open,
  onClose,
  presetSource,
  categories,
}: MergeCategoryModalProps) {
  const mergeMutation = useMergeCategoriesMutation();
  const flat = useMemo(
    () => flattenNodes(categories).filter((item) => !item.isArchived),
    [categories],
  );

  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [selectedTargetId, setSelectedTargetId] = useState<string>('');

  const effectiveSourceId = useMemo(() => {
    if (selectedSourceId && flat.some((item) => item.id === selectedSourceId)) {
      return selectedSourceId;
    }
    if (presetSource && flat.some((item) => item.id === presetSource.id)) {
      return presetSource.id;
    }
    return flat[0]?.id ?? '';
  }, [selectedSourceId, presetSource, flat]);

  const sourceNode = flat.find((item) => item.id === effectiveSourceId) ?? null;

  const targetOptions = useMemo(() => {
    if (!sourceNode) return [];
    const sourceHasChildren = sourceNode.children.length > 0;
    return flat
      .filter((candidate) => {
        if (candidate.id === sourceNode.id) return false;
        if (candidate.type !== sourceNode.type) return false;
        if (candidate.parentId === sourceNode.id) return false;
        if (sourceHasChildren && candidate.depth !== 1) return false;
        return true;
      })
      .map((item) => ({
        value: item.id,
        label: item.depth === 2 ? `↳ ${item.name}` : item.name,
      }));
  }, [flat, sourceNode]);

  const effectiveTargetId = targetOptions.some((opt) => opt.value === selectedTargetId)
    ? selectedTargetId
    : (targetOptions[0]?.value ?? '');

  const handleClose = () => {
    setSelectedSourceId(null);
    setSelectedTargetId('');
    onClose();
  };

  const handleConfirm = async () => {
    if (!sourceNode || !effectiveTargetId) return;
    await mergeMutation.mutateAsync({
      sourceCategoryId: sourceNode.id,
      targetCategoryId: effectiveTargetId,
    });
    handleClose();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Merge Categories"
      description="Atomically re-assign all transactions and subcategories from the source category into the target."
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={handleClose} disabled={mergeMutation.isPending}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={handleConfirm}
            loading={mergeMutation.isPending}
            disabled={!sourceNode || !effectiveTargetId}
            leftIcon={<GitMerge className="h-4 w-4" />}
          >
            Merge Categories
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="merge-source" className="block text-sm font-medium text-fg">
            Source category (will be removed)
          </label>
          <Select
            id="merge-source"
            value={effectiveSourceId}
            onChange={(event) => {
              setSelectedSourceId(event.target.value);
              setSelectedTargetId('');
            }}
            options={flat.map((item) => ({
              value: item.id,
              label: `${item.depth === 2 ? '↳ ' : ''}${item.name} (${item.type})`,
            }))}
            disabled={mergeMutation.isPending}
          />
        </div>

        <div className="flex items-center justify-center text-fg-muted">
          <ArrowRight className="h-4 w-4 rotate-90" aria-hidden="true" />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="merge-target" className="block text-sm font-medium text-fg">
            Target category (receives all history)
          </label>
          <Select
            id="merge-target"
            value={effectiveTargetId}
            onChange={(event) => setSelectedTargetId(event.target.value)}
            options={
              targetOptions.length > 0
                ? targetOptions
                : [{ value: '', label: 'No eligible target categories' }]
            }
            disabled={mergeMutation.isPending || targetOptions.length === 0}
          />
        </div>

        {sourceNode ? (
          <p className="text-xs text-fg-muted leading-relaxed rounded-xl border border-line bg-surface-subtle/50 p-3">
            Merging <strong className="text-fg">{sourceNode.name}</strong> runs inside a database
            transaction: every linked transaction is re-assigned to the target category
            {sourceNode.children.length > 0
              ? ` and its ${sourceNode.children.length} subcategory(s) will move under the target`
              : ''}
            .
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
