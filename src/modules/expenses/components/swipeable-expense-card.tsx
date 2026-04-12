'use client';

import { Paperclip, Pencil, Repeat, Split, Trash2 } from 'lucide-react';
import { motion, type PanInfo } from 'motion/react';
import { useState } from 'react';
import { AmountText } from '@/components/common/amount-text';
import { Checkbox } from '@/components/ui/checkbox';
import { PAYMENT_METHOD_META } from '@/constants/expenses';
import { formatDate } from '@/lib/date';
import { cn } from '@/lib/utils';
import type { ExpenseDTO } from '@/modules/expenses/schema';

export interface SwipeableExpenseCardProps {
  item: ExpenseDTO;
  accountName: string;
  categoryLabel: string;
  selected: boolean;
  onToggleSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function SwipeableExpenseCard({
  item,
  accountName,
  categoryLabel,
  selected,
  onToggleSelect,
  onEdit,
  onDelete,
}: SwipeableExpenseCardProps) {
  const [swiped, setSwiped] = useState<'none' | 'left' | 'right'>('none');

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x < -55) {
      setSwiped('left');
    } else if (info.offset.x > 55) {
      setSwiped('right');
    } else {
      setSwiped('none');
    }
  };

  return (
    <div className="relative overflow-hidden rounded-2xl">
      {/* Revealed swipe actions */}
      <div className="absolute inset-0 flex items-center justify-between px-4 bg-surface-subtle">
        <button
          type="button"
          onClick={() => {
            setSwiped('none');
            onEdit();
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent h-11 px-3 cursor-pointer"
        >
          <Pencil className="h-4 w-4" />
          Edit
        </button>
        <button
          type="button"
          onClick={() => {
            setSwiped('none');
            onDelete();
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-loss h-11 px-3 cursor-pointer"
        >
          <Trash2 className="h-4 w-4" />
          Delete
        </button>
      </div>

      <motion.div
        drag="x"
        dragConstraints={{ left: -96, right: 96 }}
        dragElastic={0.15}
        animate={{ x: swiped === 'left' ? -88 : swiped === 'right' ? 88 : 0 }}
        onDragEnd={handleDragEnd}
        className={cn(
          'relative glass-panel rounded-2xl p-4 space-y-2.5 touch-pan-y',
          selected && 'ring-1 ring-accent',
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="pt-0.5">
              <Checkbox
                checked={selected}
                onChange={onToggleSelect}
                aria-label={`Select ${item.merchant}`}
              />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-fg truncate">{item.merchant}</p>
              <p className="text-xs text-fg-muted mt-0.5 truncate">
                {categoryLabel} · {accountName} · {PAYMENT_METHOD_META[item.paymentMethod].shortLabel}
              </p>
            </div>
          </div>

          <div className="text-right shrink-0">
            <AmountText
              amountMinor={item.amount}
              currency={item.currency}
              kind="expense"
              showSign
              className="text-sm font-semibold"
            />
            <p className="text-xs text-fg-muted tabular-nums mt-0.5">
              {formatDate(item.date, { style: 'short' })}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-line/60 text-xs text-fg-muted">
          <div className="flex items-center gap-2.5 min-w-0 truncate">
            {item.isRecurring ? (
              <span className="inline-flex items-center gap-1 text-accent">
                <Repeat className="h-3 w-3" aria-hidden="true" />
                Recurring
              </span>
            ) : null}
            {item.isSplit ? (
              <span className="inline-flex items-center gap-1 text-fg-secondary">
                <Split className="h-3 w-3" aria-hidden="true" />
                Split
              </span>
            ) : null}
            {item.attachments.length > 0 ? (
              <span className="inline-flex items-center gap-1 text-fg-secondary">
                <Paperclip className="h-3 w-3" aria-hidden="true" />
                {item.attachments.length}
              </span>
            ) : null}
            {item.tags.length > 0 ? (
              <span className="truncate">{item.tags.map((t) => `#${t}`).join(' · ')}</span>
            ) : null}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onEdit}
              aria-label={`Edit ${item.merchant}`}
              className="h-9 w-9 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              aria-label={`Delete ${item.merchant}`}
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
