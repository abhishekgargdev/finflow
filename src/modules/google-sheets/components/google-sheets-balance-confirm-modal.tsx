'use client';

import { AlertTriangle, CheckCircle2, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { ACCOUNT_TYPE_MAP } from '@/constants/accounts';
import { fromMinor, toMinor } from '@/lib/money';
import { cn } from '@/lib/utils';
import { useAccountsQuery } from '@/modules/accounts/hooks';
import type { ConfirmedAccountBalanceInput } from '../schema';

export interface GoogleSheetsBalanceConfirmModalProps {
  open: boolean;
  loading?: boolean;
  spreadsheetTitle: string;
  selectedTabNames: string;
  hasExistingSpreadsheet: boolean;
  onClose: () => void;
  onConfirm: (confirmedBalances: ConfirmedAccountBalanceInput[]) => void;
}

function formatAmount(major: number, currency: string): string {
  return `${currency} ${major.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Prompts the user to enter/confirm their actual bank & account balances before
 * uploading data to Google Sheets. Matching accounts sync directly; mismatches
 * preview the exact Income or Expense adjustment entry that will be inserted.
 */
export function GoogleSheetsBalanceConfirmModal({
  open,
  loading = false,
  spreadsheetTitle,
  selectedTabNames,
  hasExistingSpreadsheet,
  onClose,
  onConfirm,
}: GoogleSheetsBalanceConfirmModalProps) {
  const accountsQuery = useAccountsQuery({ includeArchived: false });
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const accounts = useMemo(
    () => accountsQuery.data?.accounts ?? [],
    [accountsQuery.data?.accounts],
  );

  const evaluations = useMemo(() => {
    return accounts.map((acc) => {
      const currentMajor = fromMinor(acc.currentBalance, acc.currency);
      const rawValue = drafts[acc.id] !== undefined ? drafts[acc.id] : String(currentMajor);
      const cleaned = rawValue.replace(/,/g, '').trim();
      const parsed = cleaned === '' ? NaN : Number(cleaned);
      const isValid = Number.isFinite(parsed);
      const actualMinor = isValid ? toMinor(parsed, acc.currency) : acc.currentBalance;
      const deltaMinor = isValid ? actualMinor - acc.currentBalance : 0;
      const deltaMajor = fromMinor(deltaMinor, acc.currency);

      return {
        account: acc,
        currentMajor,
        rawValue,
        isValid,
        actualMajor: isValid ? parsed : currentMajor,
        deltaMinor,
        deltaMajor,
        status: !isValid
          ? ('invalid' as const)
          : deltaMinor === 0
            ? ('matched' as const)
            : deltaMinor > 0
              ? ('income' as const)
              : ('expense' as const),
      };
    });
  }, [accounts, drafts]);

  const summary = useMemo(() => {
    let matchedCount = 0;
    let incomeCount = 0;
    let expenseCount = 0;
    let invalidCount = 0;

    for (const row of evaluations) {
      if (row.status === 'matched') matchedCount += 1;
      else if (row.status === 'income') incomeCount += 1;
      else if (row.status === 'expense') expenseCount += 1;
      else invalidCount += 1;
    }

    return { matchedCount, incomeCount, expenseCount, invalidCount };
  }, [evaluations]);

  const handleClose = () => {
    if (loading) return;
    setDrafts({});
    onClose();
  };

  const handleConfirm = () => {
    if (summary.invalidCount > 0) return;
    const confirmed: ConfirmedAccountBalanceInput[] = evaluations.map((row) => ({
      accountId: row.account.id,
      actualBalance: row.actualMajor,
    }));
    setDrafts({});
    onConfirm(confirmed);
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      size="lg"
      title={
        hasExistingSpreadsheet
          ? `Confirm account balances before syncing "${spreadsheetTitle}"`
          : `Confirm account balances before creating "${spreadsheetTitle}"`
      }
      description={`Verify your actual balance for each account below. Matching accounts sync directly; differences automatically add an adjustment entry in Income or Expense before uploading (${selectedTabNames}).`}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant="gain">{summary.matchedCount} matched</Badge>
            {summary.incomeCount > 0 ? (
              <Badge variant="info">{summary.incomeCount} income adjustment</Badge>
            ) : null}
            {summary.expenseCount > 0 ? (
              <Badge variant="warning">{summary.expenseCount} expense adjustment</Badge>
            ) : null}
            {summary.invalidCount > 0 ? (
              <Badge variant="loss">{summary.invalidCount} invalid</Badge>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" disabled={loading} onClick={handleClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={loading}
              disabled={accountsQuery.isLoading || summary.invalidCount > 0}
              onClick={handleConfirm}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {summary.incomeCount > 0 || summary.expenseCount > 0
                ? 'Adjust & Sync to Sheet'
                : 'Confirm & Sync'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        {accountsQuery.isLoading ? (
          <div className="space-y-2.5">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
        ) : accounts.length === 0 ? (
          <div className="rounded-xl border border-line bg-surface-subtle/60 p-4 text-sm text-fg-muted">
            No active accounts found yet. Click <strong>Confirm &amp; Sync</strong> to upload your
            current workspace data to Google Sheets.
          </div>
        ) : (
          <div className="space-y-2.5">
            {evaluations.map((row) => {
              const typeMeta = ACCOUNT_TYPE_MAP[row.account.type];
              const inputId = `gs-confirm-balance-${row.account.id}`;

              return (
                <div
                  key={row.account.id}
                  className={cn(
                    'flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between',
                    row.status === 'invalid'
                      ? 'border-loss/50 bg-loss-soft/20'
                      : row.status === 'income'
                        ? 'border-gain/40 bg-gain-soft/15'
                        : row.status === 'expense'
                          ? 'border-warning/40 bg-warning-soft/15'
                          : 'border-line bg-surface-subtle/40',
                  )}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor={inputId} className="truncate text-sm font-semibold text-fg">
                        {row.account.name}
                      </label>
                      <Badge variant="neutral" className="text-[10px]">
                        {typeMeta.label}
                      </Badge>
                    </div>
                    <p className="text-xs text-fg-muted tabular-nums">
                      FinFlow balance:{' '}
                      <span className="font-medium text-fg-secondary">
                        {formatAmount(row.currentMajor, row.account.currency)}
                      </span>
                      {row.account.bankName ? ` · ${row.account.bankName}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-col items-stretch gap-1.5 sm:w-60 sm:items-end">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-fg-muted">
                        {row.account.currency}
                      </span>
                      <Input
                        id={inputId}
                        type="number"
                        step="0.01"
                        value={row.rawValue}
                        disabled={loading}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [row.account.id]: e.target.value,
                          }))
                        }
                        className="h-9 text-right font-medium tabular-nums"
                        aria-invalid={!row.isValid}
                      />
                    </div>

                    {row.status === 'matched' ? (
                      <p className="inline-flex items-center gap-1 text-[11px] font-medium text-gain">
                        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                        Matched — no adjustment needed
                      </p>
                    ) : row.status === 'income' ? (
                      <p className="inline-flex items-center gap-1 text-[11px] font-medium text-gain tabular-nums">
                        <TrendingUp className="h-3 w-3 shrink-0" aria-hidden="true" />+ Income entry
                        ({formatAmount(Math.abs(row.deltaMajor), row.account.currency)})
                      </p>
                    ) : row.status === 'expense' ? (
                      <p className="inline-flex items-center gap-1 text-[11px] font-medium text-loss tabular-nums">
                        <TrendingDown className="h-3 w-3 shrink-0" aria-hidden="true" />+ Expense
                        entry ({formatAmount(Math.abs(row.deltaMajor), row.account.currency)})
                      </p>
                    ) : (
                      <p className="inline-flex items-center gap-1 text-[11px] font-medium text-loss">
                        <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                        Enter a valid numeric balance
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="text-[11px] leading-relaxed text-fg-muted">
          Tip: For credit cards, enter a negative amount if you owe money (e.g.{' '}
          <code>-14500.00</code>). Any mismatch adds a tagged <strong>Balance Adjustment</strong>{' '}
          entry in Income or Expenses and updates the account balance before uploading.
        </p>
      </div>
    </Modal>
  );
}
