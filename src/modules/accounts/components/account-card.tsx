'use client';

import {
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarClock,
  GripVertical,
  Pencil,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { AmountText } from '@/components/common/amount-text';
import { AccountBankGlyph } from '@/components/illustrations';
import { Tooltip } from '@/components/ui/tooltip';
import { ACCOUNT_TYPE_MAP } from '@/constants/accounts';
import { getCategoryColorOption } from '@/constants/categories';
import { ROUTES } from '@/constants/routes';
import { formatMoney } from '@/lib/money';
import { SMOOTH_EASE, staggerItem } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { maskLast4 } from '@/modules/accounts/calculations';
import type { AccountDTO } from '@/modules/accounts/schema';

export interface AccountCardProps {
  account: AccountDTO;
  draggable?: boolean;
  isDragging?: boolean;
  isDropTarget?: boolean;
  onDragStart?: () => void;
  onDragOver?: (event: React.DragEvent<HTMLDivElement>) => void;
  onDrop?: () => void;
  onDragEnd?: () => void;
  onTransfer: (account: AccountDTO) => void;
  onAdjust: (account: AccountDTO) => void;
  onEdit: (account: AccountDTO) => void;
  onToggleArchive: (account: AccountDTO) => void;
  onDelete: (account: AccountDTO) => void;
}

export function AccountCard({
  account,
  draggable = false,
  isDragging = false,
  isDropTarget = false,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onTransfer,
  onAdjust,
  onEdit,
  onToggleArchive,
  onDelete,
}: AccountCardProps) {
  const colorOption = getCategoryColorOption(account.color);
  const typeMeta = ACCOUNT_TYPE_MAP[account.type];
  const maskedDigits = maskLast4(account.last4);
  const credit = account.creditMetrics;

  const utilizationBarClass =
    credit?.status === 'critical'
      ? 'bg-loss'
      : credit?.status === 'warning'
        ? 'bg-warning'
        : 'bg-gain';

  return (
    <motion.div
      variants={staggerItem}
      layout="position"
      transition={{ duration: 0.22, ease: SMOOTH_EASE }}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className={cn(
        'group relative glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4 overflow-hidden transition-all',
        account.isArchived && 'opacity-70',
        isDragging && 'opacity-45 scale-[0.98]',
        isDropTarget && 'ring-2 ring-accent',
      )}
    >
      {/* Subtle Brand Ambient Glow */}
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute -top-12 -right-12 h-32 w-32 rounded-full opacity-[0.14] blur-2xl transition-opacity group-hover:opacity-[0.22]',
          colorOption.swatchClass,
        )}
      />

      {/* Top Row: Icon + Identity + Drag Handle */}
      <div className="relative flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span
            className={cn(
              'h-11 w-11 rounded-xl flex items-center justify-center shrink-0',
              colorOption.softBgClass,
              colorOption.textClass,
            )}
          >
            <AccountBankGlyph type={account.type} className="h-5 w-5" />
          </span>

          <div className="min-w-0">
            <Link
              href={`${ROUTES.ACCOUNTS}/${account.id}`}
              className="inline-flex items-center gap-1 text-base font-semibold text-fg hover:text-accent transition-colors max-w-full"
            >
              <span className="truncate">{account.name}</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
            </Link>
            <p className="text-xs text-fg-muted mt-0.5 truncate">
              {account.bankName ? `${account.bankName} · ` : ''}
              {typeMeta.shortLabel}
              {account.isDefault ? ' · Default' : ''}
              {account.isArchived ? ' · Archived' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {maskedDigits ? (
            <span className="text-xs font-medium text-fg-secondary tabular-nums tracking-wider">
              {maskedDigits}
            </span>
          ) : null}
          {draggable ? (
            <span
              title="Drag to reorder"
              aria-label="Drag to reorder account card"
              className="h-7 w-7 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle cursor-grab active:cursor-grabbing"
            >
              <GripVertical className="h-4 w-4" aria-hidden="true" />
            </span>
          ) : null}
        </div>
      </div>

      {/* Balance Block */}
      <div className="relative space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <p className="text-xs text-fg-muted">
              {account.type === 'credit_card' ? 'Statement Balance' : 'Current Balance'}
            </p>
            <AmountText
              amountMinor={account.currentBalance}
              currency={account.currency}
              type={account.currentBalance < 0 ? 'expense' : 'neutral'}
              showSign={account.currentBalance < 0}
              className="text-2xl font-semibold mt-0.5 block"
            />
          </div>
          <span className="text-xs font-medium text-fg-muted">{account.currency}</span>
        </div>

        {/* Credit Card Utilization Bar & Due Date Reminder */}
        {credit ? (
          <div className="space-y-2 pt-2 border-t border-line">
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span className="text-fg-secondary">
                Used{' '}
                <strong className="text-fg font-medium">
                  {formatMoney(credit.usedMinor, { currency: account.currency })}
                </strong>{' '}
                of {formatMoney(credit.creditLimitMinor, { currency: account.currency })}
              </span>
              <span
                className={cn(
                  'font-semibold',
                  credit.status === 'critical'
                    ? 'text-loss'
                    : credit.status === 'warning'
                      ? 'text-warning'
                      : 'text-gain',
                )}
              >
                {credit.utilizationPercent.toFixed(0)}%
              </span>
            </div>

            <div
              className="h-2 w-full rounded-full bg-surface-subtle overflow-hidden"
              role="progressbar"
              aria-valuenow={Math.min(100, Math.round(credit.utilizationPercent))}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Credit utilization"
            >
              <div
                className={cn('h-full rounded-full transition-all duration-300', utilizationBarClass)}
                style={{ width: `${Math.min(100, Math.max(0, credit.utilizationPercent))}%` }}
              />
            </div>

            {credit.dueReminderText ? (
              <div
                className={cn(
                  'flex items-center gap-1.5 text-xs',
                  credit.dueSoon ? 'text-warning font-medium' : 'text-fg-muted',
                )}
              >
                <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {credit.dueReminderText}
                  {credit.billingDay ? ` · Bill day ${credit.billingDay}` : ''}
                </span>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Footer Quick Actions */}
      <div className="relative border-t border-line pt-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {!account.isArchived ? (
            <>
              <button
                type="button"
                onClick={() => onTransfer(account)}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 h-8 text-xs font-medium text-accent hover:bg-accent-soft transition-colors cursor-pointer whitespace-nowrap"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                Transfer
              </button>
              <button
                type="button"
                onClick={() => onAdjust(account)}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 h-8 text-xs font-medium text-fg-secondary hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                Adjust
              </button>
            </>
          ) : (
            <span className="text-xs text-fg-muted">Archived</span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <Tooltip content="Edit account">
            <button
              type="button"
              onClick={() => onEdit(account)}
              aria-label={`Edit ${account.name}`}
              className="h-8 w-8 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
          <Tooltip content={account.isArchived ? 'Unarchive account' : 'Archive account'}>
            <button
              type="button"
              onClick={() => onToggleArchive(account)}
              aria-label={account.isArchived ? `Unarchive ${account.name}` : `Archive ${account.name}`}
              className="h-8 w-8 rounded-lg flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              {account.isArchived ? (
                <ArchiveRestore className="h-3.5 w-3.5" />
              ) : (
                <Archive className="h-3.5 w-3.5" />
              )}
            </button>
          </Tooltip>
          <Tooltip content="Delete or archive">
            <button
              type="button"
              onClick={() => onDelete(account)}
              aria-label={`Delete ${account.name}`}
              className="h-8 w-8 rounded-lg flex items-center justify-center text-fg-muted hover:text-loss hover:bg-loss-soft transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
        </div>
      </div>
    </motion.div>
  );
}
