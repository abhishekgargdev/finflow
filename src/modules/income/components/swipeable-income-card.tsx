'use client';

import { Pencil, Repeat, Trash2 } from 'lucide-react';
import { motion, useReducedMotion, type PanInfo } from 'motion/react';
import { useState } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { CategoryIcon } from '@/components/common/category-icon';
import { Checkbox } from '@/components/ui/checkbox';
import {
  getCategoryColorOption,
  type CategoryIconKey,
  type CategoryTone,
} from '@/constants/categories';
import { INCOME_STATUS_META, RECURRENCE_FREQUENCY_LABELS } from '@/constants/income';
import { formatDate } from '@/lib/date';
import { cn } from '@/lib/utils';
import type { IncomeDTO } from '@/modules/income/schema';

export interface SwipeableIncomeCardProps {
  income: IncomeDTO;
  accountName: string;
  categoryName: string;
  categoryIcon: CategoryIconKey;
  categoryColor: CategoryTone;
  selected: boolean;
  onToggleSelect: (id: string) => void;
  onEdit: (income: IncomeDTO) => void;
  onDelete: (income: IncomeDTO) => void;
}

const SWIPE_TRIGGER_PX = 76;

/**
 * Mobile income card supporting horizontal swipe-right to edit and swipe-left to delete,
 * plus accessible tap controls for non-touch or reduced-motion users.
 */
export function SwipeableIncomeCard({
  income,
  accountName,
  categoryName,
  categoryIcon,
  categoryColor,
  selected,
  onToggleSelect,
  onEdit,
  onDelete,
}: SwipeableIncomeCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const [swipeHint, setSwipeHint] = useState<'none' | 'edit' | 'delete'>('none');
  const colorOption = getCategoryColorOption(categoryColor);

  const handleDrag = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x > 30) {
      setSwipeHint('edit');
    } else if (info.offset.x < -30) {
      setSwipeHint('delete');
    } else {
      setSwipeHint('none');
    }
  };

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    setSwipeHint('none');
    if (info.offset.x >= SWIPE_TRIGGER_PX) {
      onEdit(income);
    } else if (info.offset.x <= -SWIPE_TRIGGER_PX) {
      onDelete(income);
    }
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-line">
      {/* Swipe Reveal Underlay */}
      <div
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-between px-5 pointer-events-none"
      >
        <div
          className={cn(
            'flex items-center gap-2 text-xs font-semibold transition-opacity',
            swipeHint === 'edit' ? 'text-accent opacity-100' : 'text-fg-muted opacity-40',
          )}
        >
          <Pencil className="h-4 w-4" />
          <span>Edit</span>
        </div>
        <div
          className={cn(
            'flex items-center gap-2 text-xs font-semibold transition-opacity',
            swipeHint === 'delete' ? 'text-loss opacity-100' : 'text-fg-muted opacity-40',
          )}
        >
          <span>Delete</span>
          <Trash2 className="h-4 w-4" />
        </div>
      </div>

      {/* Draggable Foreground Card */}
      <motion.div
        drag={prefersReducedMotion ? false : 'x'}
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.45}
        onDrag={handleDrag}
        onDragEnd={handleDragEnd}
        className={cn(
          'relative bg-surface p-4 space-y-2.5 touch-pan-y select-none',
          selected && 'bg-accent-soft/20',
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <Checkbox
              checked={selected}
              onChange={() => onToggleSelect(income.id)}
              aria-label={`Select ${income.title}`}
              className="min-h-0 py-0 mt-0.5"
            />
            <span
              className={cn(
                'h-9 w-9 rounded-xl flex items-center justify-center shrink-0',
                colorOption.softBgClass,
                colorOption.textClass,
              )}
            >
              <CategoryIcon icon={categoryIcon} className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-fg truncate">{income.title}</p>
              <p className="text-xs text-fg-muted mt-0.5 truncate">
                {categoryName} · {accountName}
              </p>
            </div>
          </div>

          <div className="text-right shrink-0">
            <AmountText amountMinor={income.amount} currency={income.currency} showSign />
            <p className="text-[11px] text-fg-muted tabular-nums mt-0.5">
              {formatDate(income.date, { style: 'short' })}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-line/60 text-xs text-fg-muted">
          <div className="flex items-center gap-2 min-w-0 truncate">
            <span>{INCOME_STATUS_META[income.status].label}</span>
            {income.isRecurring && income.recurrenceRule ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-accent">
                  <Repeat className="h-3 w-3" aria-hidden="true" />
                  {RECURRENCE_FREQUENCY_LABELS[income.recurrenceRule.frequency]}
                </span>
              </>
            ) : null}
            {income.tags.length > 0 ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{income.tags.map((t) => `#${t}`).join(' ')}</span>
              </>
            ) : null}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onEdit(income)}
              aria-label={`Edit ${income.title}`}
              className="h-9 w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(income)}
              aria-label={`Delete ${income.title}`}
              className="h-9 w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-loss hover:bg-loss-soft cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
