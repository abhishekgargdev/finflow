'use client';

import { Plus, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { SUPPORTED_CURRENCY_CODES, type CurrencyCode } from '@/constants/currencies';
import { ASSET_TYPE_LABELS, LIVE_FEED_ASSET_TYPES, type AssetType } from '@/constants/investments';
import { formatMoney } from '@/lib/money';
import type { HoldingPrefill } from '@/modules/investments/components/holding-form-modal';
import {
  useAddWatchlistMutation,
  useRemoveWatchlistMutation,
  useWatchlistQuery,
} from '@/modules/investments/hooks';

interface WatchlistPanelProps {
  onAddAsHolding: (prefill: HoldingPrefill) => void;
}

const LIVE_TYPE_OPTIONS = LIVE_FEED_ASSET_TYPES.map((t) => ({
  value: t,
  label: ASSET_TYPE_LABELS[t],
}));
const CURRENCY_OPTIONS = SUPPORTED_CURRENCY_CODES.map((c) => ({ value: c, label: c }));

export function WatchlistPanel({ onAddAsHolding }: WatchlistPanelProps) {
  const { data: items, isLoading, isError, error, refetch } = useWatchlistQuery();
  const addMutation = useAddWatchlistMutation();
  const removeMutation = useRemoveWatchlistMutation();

  const [symbol, setSymbol] = useState('');
  const [name, setName] = useState('');
  const [assetType, setAssetType] = useState<AssetType>('stock');
  const [exchange, setExchange] = useState('NSE');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!symbol.trim() || !name.trim()) return;
    await addMutation.mutateAsync({
      symbol: symbol.trim().toUpperCase(),
      name: name.trim(),
      assetType,
      exchange: exchange.trim().toUpperCase(),
      currency,
    });
    setSymbol('');
    setName('');
  }

  return (
    <div className="space-y-5">
      <Card className="p-4">
        <form onSubmit={handleAdd} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-6">
          <Input
            aria-label="Symbol"
            placeholder="Symbol (e.g. INFY, BTC)"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            disabled={addMutation.isPending}
          />
          <div className="sm:col-span-2">
            <Input
              aria-label="Asset name"
              placeholder="Name (e.g. Infosys Ltd)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={addMutation.isPending}
            />
          </div>
          <Select
            aria-label="Asset type"
            value={assetType}
            onChange={(e) => {
              const next = e.target.value as AssetType;
              setAssetType(next);
              if (next === 'mutual_fund') setExchange('AMFI');
              else if (next === 'crypto') setExchange('COINGECKO');
              else if (next === 'gold' || next === 'silver') setExchange('MCX');
              else setExchange('NSE');
            }}
            options={LIVE_TYPE_OPTIONS}
            disabled={addMutation.isPending}
          />
          <Select
            aria-label="Currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
            options={CURRENCY_OPTIONS}
            disabled={addMutation.isPending}
          />
          <Button type="submit" loading={addMutation.isPending} className="w-full">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Watch</span>
          </Button>
        </form>
      </Card>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Skeleton key={idx} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState message={error.message} onRetry={() => void refetch()} />
      ) : !items || items.length === 0 ? (
        <EmptyState
          illustration="investmentGrowth"
          illustrationTone="info"
          title="Your watchlist is empty"
          description="Track Indian stocks (NSE/BSE), AMFI mutual fund scheme codes, crypto, or bullion prices live."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const q = item.quote;
            const isUp = (q?.changePercent ?? 0) >= 0;
            return (
              <Card
                key={`${item.assetType}-${item.symbol}`}
                className="flex flex-col justify-between gap-3 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-fg">{item.symbol}</div>
                    <div className="truncate text-xs text-fg-muted">
                      {item.name} · {item.exchange || ASSET_TYPE_LABELS[item.assetType]}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Remove ${item.symbol} from watchlist`}
                    onClick={() => removeMutation.mutate(item.symbol)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-fg-muted" aria-hidden="true" />
                  </Button>
                </div>

                <div className="flex items-end justify-between gap-2">
                  <div>
                    <div className="font-mono text-lg font-semibold text-fg tabular-nums">
                      {q
                        ? formatMoney(q.priceMinor, { currency: q.currency })
                        : 'Quote unavailable'}
                    </div>
                    {q ? (
                      <div
                        className={`flex items-center gap-1 font-mono text-xs tabular-nums ${
                          isUp ? 'text-gain' : 'text-loss'
                        }`}
                      >
                        {isUp ? (
                          <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {isUp ? '+' : ''}
                          {q.changePercent.toFixed(2)}%
                        </span>
                        {q.isStale ? (
                          <span className="ml-1 font-sans text-warning">· Stale</span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      onAddAsHolding({
                        symbol: item.symbol,
                        name: item.name,
                        assetType: item.assetType,
                        exchange: item.exchange,
                        currency: item.currency,
                      })
                    }
                  >
                    Buy / Track
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
