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
        ? 'gain'
        : item.subType === 'expense'
          ? 'loss'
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
        'w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors cursor-pointer min-h-[44px]',
        active ? 'bg-accent-soft text-fg' : 'text-fg hover:bg-surface-subtle',
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="h-8 w-8 rounded-lg bg-surface-subtle flex items-center justify-center shrink-0">
          <ResultIcon item={item} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium truncate">{item.title}</p>
          <p className="text-xs text-fg-muted truncate">{item.subtitle}</p>
        </div>
      </div>

      {item.amountMinor !== null && item.currency ? (
        <AmountText
          minorUnits={item.amountMinor}
          currency={item.currency}
          kind={amountKind}
          className="text-xs font-semibold shrink-0 tabular-nums"
        />
      ) : null}
    </button>
  );
}
