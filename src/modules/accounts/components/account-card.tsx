'use client';

import {
  AlertTriangle,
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
  const isLowBalance =
    account.type !== 'credit_card' &&
    typeof account.minimumBalance === 'number' &&
    account.minimumBalance > 0 &&
    account.currentBalance < account.minimumBalance;
  const lowBalanceShortfall = isLowBalance ? account.minimumBalance! - account.currentBalance : 0;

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
        'group glass-panel relative flex flex-col justify-between gap-4 overflow-hidden rounded-2xl p-5 transition-all',
        account.isArchived && 'opacity-70',
        isDragging && 'scale-[0.98] opacity-45',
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
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={cn(
              'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl',
              colorOption.softBgClass,
              colorOption.textClass,
            )}
          >
            <AccountBankGlyph type={account.type} className="h-5 w-5" />
          </span>

          <div className="min-w-0">
            <Link
              href={`${ROUTES.ACCOUNTS}/${account.id}`}
              className="inline-flex max-w-full items-center gap-1 text-base font-semibold text-fg transition-colors hover:text-accent"
            >
              <span className="truncate">{account.name}</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
            </Link>
            <p className="mt-0.5 truncate text-xs text-fg-muted">
              {account.bankName ? `${account.bankName} · ` : ''}
              {typeMeta.shortLabel}
              {account.isDefault ? ' · Default' : ''}
              {account.isArchived ? ' · Archived' : ''}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {maskedDigits ? (
            <span className="text-xs font-medium tracking-wider text-fg-secondary tabular-nums">
              {maskedDigits}
            </span>
          ) : null}
          {draggable ? (
            <span
              title="Drag to reorder"
              aria-label="Drag to reorder account card"
              className="flex h-7 w-7 cursor-grab items-center justify-center rounded-lg text-fg-muted hover:bg-surface-subtle hover:text-fg active:cursor-grabbing"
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
              className="mt-0.5 block text-2xl font-semibold"
            />
          </div>
          <span className="text-xs font-medium text-fg-muted">{account.currency}</span>
        </div>

        {/* Low Balance Reminder Alert */}
        {isLowBalance && account.minimumBalance !== null ? (
          <div className="flex items-start gap-2 rounded-xl border border-warning/40 bg-warning-soft/20 px-3 py-2 text-xs text-warning">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="leading-snug">
              Low balance — below{' '}
              <strong className="font-semibold tabular-nums">
                {formatMoney(account.minimumBalance, { currency: account.currency })}
              </strong>{' '}
              minimum (short by{' '}
              <strong className="font-semibold tabular-nums">
                {formatMoney(lowBalanceShortfall, { currency: account.currency })}
              </strong>
              ).
            </span>
          </div>
        ) : null}

        {/* Credit Card Utilization Bar & Due Date Reminder */}
        {credit ? (
          <div className="space-y-2 border-t border-line pt-2">
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span className="text-fg-secondary">
                Used{' '}
                <strong className="font-medium text-fg">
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
              className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle"
              role="progressbar"
              aria-valuenow={Math.min(100, Math.round(credit.utilizationPercent))}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Credit utilization"
            >
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-300',
                  utilizationBarClass,
                )}
                style={{ width: `${Math.min(100, Math.max(0, credit.utilizationPercent))}%` }}
              />
            </div>

            {credit.dueReminderText ? (
              <div
                className={cn(
                  'flex items-center gap-1.5 text-xs',
                  credit.dueSoon ? 'font-medium text-warning' : 'text-fg-muted',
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
      <div className="relative flex items-center justify-between gap-2 border-t border-line pt-3">
        <div className="flex items-center gap-1">
          {!account.isArchived ? (
            <>
              <button
                type="button"
                onClick={() => onTransfer(account)}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap text-accent transition-colors hover:bg-accent-soft"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                Transfer
              </button>
              <button
                type="button"
                onClick={() => onAdjust(account)}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap text-fg-secondary transition-colors hover:bg-surface-subtle hover:text-fg"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                Adjust
              </button>
            </>
          ) : (
            <span className="text-xs text-fg-muted">Archived</span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Tooltip content="Edit account">
            <button
              type="button"
              onClick={() => onEdit(account)}
              aria-label={`Edit ${account.name}`}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-subtle hover:text-fg"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
          <Tooltip content={account.isArchived ? 'Unarchive account' : 'Archive account'}>
            <button
              type="button"
              onClick={() => onToggleArchive(account)}
              aria-label={
                account.isArchived ? `Unarchive ${account.name}` : `Archive ${account.name}`
              }
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-subtle hover:text-fg"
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
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-loss-soft hover:text-loss"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
        </div>
      </div>
    </motion.div>
  );
}
