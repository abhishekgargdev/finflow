'use client';

import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Compass,
  FolderLock,
  HandCoins,
  Tags,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { AmountText } from '@/components/common/amount-text';
import { cn } from '@/lib/utils';
import type { SearchResultItemDTO } from '@/modules/search/schema';

interface SearchResultRowProps {
  item: SearchResultItemDTO;
  active: boolean;
  onSelect: () => void;
  onHover: () => void;
}

function ResultIcon({ item }: { item: SearchResultItemDTO }) {
  if (item.group === 'transactions') {
    if (item.subType === 'income') {
      return <ArrowDownLeft className="h-4 w-4 text-gain" aria-hidden="true" />;
    }
    if (item.subType === 'transfer') {
      return <ArrowLeftRight className="h-4 w-4 text-accent" aria-hidden="true" />;
    }
    return <ArrowUpRight className="h-4 w-4 text-loss" aria-hidden="true" />;
  }
  switch (item.group) {
    case 'accounts':
      return <Wallet className="h-4 w-4 text-accent" aria-hidden="true" />;
    case 'categories':
      return <Tags className="h-4 w-4 text-fg-secondary" aria-hidden="true" />;
    case 'loans':
      return <HandCoins className="h-4 w-4 text-warning" aria-hidden="true" />;
    case 'holdings':
      return <TrendingUp className="h-4 w-4 text-gain" aria-hidden="true" />;
    case 'groups':
      return <Users className="h-4 w-4 text-accent" aria-hidden="true" />;
    case 'documents':
      return <FolderLock className="h-4 w-4 text-fg-secondary" aria-hidden="true" />;
    default:
      return <Compass className="h-4 w-4 text-fg-secondary" aria-hidden="true" />;
  }
}

export function SearchResultRow({ item, active, onSelect, onHover }: SearchResultRowProps) {
  const amountKind =
    item.group === 'transactions'
      ? item.subType === 'income'
        ? 'income'
        : item.subType === 'expense'
          ? 'expense'
          : 'neutral'
      : 'neutral';

  return (
    <button
      id={`search-opt-${item.group}-${item.id}`}
      role="option"
      aria-selected={active}
      type="button"
      onMouseEnter={onHover}
      onClick={onSelect}
      className={cn(
        'flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors',
        active ? 'bg-accent-soft text-fg' : 'text-fg hover:bg-surface-subtle',
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-subtle">
          <ResultIcon item={item} />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{item.title}</p>
          <p className="truncate text-xs text-fg-muted">{item.subtitle}</p>
        </div>
      </div>

      {item.amountMinor !== null && item.currency ? (
        <AmountText
          minorUnits={item.amountMinor}
          currency={item.currency}
          kind={amountKind}
          className="shrink-0 text-xs font-semibold tabular-nums"
        />
      ) : null}
    </button>
  );
}
