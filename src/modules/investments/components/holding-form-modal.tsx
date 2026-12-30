'use client';

import { useState } from 'react';
import { FieldWrapper } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { MoneyInput } from '@/components/ui/money-input';
import { Select } from '@/components/ui/select';
import { SUPPORTED_CURRENCY_CODES, type CurrencyCode } from '@/constants/currencies';
import {
  ASSET_TYPE_LABELS,
  ASSET_TYPES,
  COMPOUNDING_FREQUENCIES,
  INVESTMENT_EXCHANGES,
  SIP_FREQUENCIES,
  type AssetType,
  type CompoundingFrequency,
  type SipFrequency,
} from '@/constants/investments';
import { isFixedReturnAsset } from '@/modules/investments/calculations';
import { useCreateHoldingMutation, useUpdateHoldingMutation } from '@/modules/investments/hooks';
import type { HoldingDTO } from '@/modules/investments/schema';

export interface AccountOption {
  id: string;
  name: string;
  currency: CurrencyCode;
}

export interface HoldingPrefill {
  symbol?: string;
  name?: string;
  assetType?: AssetType;
  exchange?: string;
  currency?: CurrencyCode;
}

interface HoldingFormModalProps {
  open: boolean;
  onClose: () => void;
  accounts: AccountOption[];
  holding?: HoldingDTO | null;
  prefill?: HoldingPrefill | null;
}

const ASSET_OPTIONS = ASSET_TYPES.map((t) => ({ value: t, label: ASSET_TYPE_LABELS[t] }));
const EXCHANGE_OPTIONS = [
  { value: '', label: 'None / Manual' },
  ...INVESTMENT_EXCHANGES.map((e) => ({ value: e, label: e })),
];
const CURRENCY_OPTIONS = SUPPORTED_CURRENCY_CODES.map((c) => ({ value: c, label: c }));
const COMPOUND_OPTIONS = COMPOUNDING_FREQUENCIES.map((c) => ({
  value: c,
  label: c.charAt(0).toUpperCase() + c.slice(1),
}));
const SIP_FREQ_OPTIONS = SIP_FREQUENCIES.map((f) => ({
  value: f,
  label: f === 'monthly' ? 'Monthly' : 'Weekly',
}));

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function HoldingFormModal({
  open,
  onClose,
  accounts,
  holding,
  prefill,
}: HoldingFormModalProps) {
  const isEdit = Boolean(holding);

  const [assetType, setAssetType] = useState<AssetType>(
    holding?.assetType ?? prefill?.assetType ?? 'stock',
  );
  const [symbol, setSymbol] = useState(holding?.symbol ?? prefill?.symbol ?? '');
  const [name, setName] = useState(holding?.name ?? prefill?.name ?? '');
  const [exchange, setExchange] = useState(
    holding?.exchange ?? prefill?.exchange ?? (assetType === 'stock' ? 'NSE' : ''),
  );
  const [quantity, setQuantity] = useState(holding ? String(holding.quantity) : '1');
  const [avgBuyPrice, setAvgBuyPrice] = useState<number>(holding?.avgBuyPriceMinor ?? 0);
  const [currency, setCurrency] = useState<CurrencyCode>(
    holding?.currency ?? prefill?.currency ?? 'INR',
  );
  const [accountId, setAccountId] = useState(holding?.accountId ?? '');
  const [purchaseDate, setPurchaseDate] = useState(todayIsoDate());
  const [syncAccountBalance, setSyncAccountBalance] = useState(false);
  const [notes, setNotes] = useState(holding?.notes ?? '');

  // Fixed-return config (FD, RD, PPF, NPS, Bond)
  const [annualRate, setAnnualRate] = useState(
    holding?.fixedReturn ? String(holding.fixedReturn.annualRatePercent) : '7.1',
  );
  const [fixedStartDate, setFixedStartDate] = useState(
    holding?.fixedReturn?.startDate.slice(0, 10) ?? todayIsoDate(),
  );
  const [fixedMaturityDate, setFixedMaturityDate] = useState(
    holding?.fixedReturn?.maturityDate?.slice(0, 10) ?? '',
  );
  const [compounding, setCompounding] = useState<CompoundingFrequency>(
    holding?.fixedReturn?.compoundingFrequency ?? 'quarterly',
  );
  const [rdMonthlyMinor, setRdMonthlyMinor] = useState<number>(
    holding?.fixedReturn?.monthlyInstallmentMinor ?? 0,
  );

  // SIP tracker config
  const [hasSip, setHasSip] = useState(Boolean(holding?.sip?.active));
  const [sipAmountMinor, setSipAmountMinor] = useState<number>(
    holding?.sip?.amountMinor ?? 500_000,
  );
  const [sipFrequency, setSipFrequency] = useState<SipFrequency>(
    holding?.sip?.frequency ?? 'monthly',
  );
  const [sipDay, setSipDay] = useState(String(holding?.sip?.dayOfMonth ?? 5));
  const [sipNextRun, setSipNextRun] = useState(
    holding?.sip?.nextRunAt.slice(0, 10) ?? todayIsoDate(),
  );

  // Alerts & Income opt-in
  const [lossThreshold, setLossThreshold] = useState(
    holding?.lossAlertThresholdPercent ? String(holding.lossAlertThresholdPercent) : '',
  );
  const [autoPostIncome, setAutoPostIncome] = useState(Boolean(holding?.autoPostIncome));
  const [formError, setFormError] = useState<string | null>(null);

  const createMutation = useCreateHoldingMutation();
  const updateMutation = useUpdateHoldingMutation(holding?.id ?? '');
  const submitting = createMutation.isPending || updateMutation.isPending;

  const isFixed = isFixedReturnAsset(assetType);

  const accountOptions = [
    { value: '', label: 'None (Manual tracking)' },
    ...accounts.map((a) => ({ value: a.id, label: `${a.name} (${a.currency})` })),
  ];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!symbol.trim() || !name.trim()) {
      setFormError('Symbol/code and holding name are required.');
      return;
    }

    const parsedQty = Number(quantity);
    if (!isEdit && (!Number.isFinite(parsedQty) || parsedQty < 0)) {
      setFormError('Enter a valid non-negative quantity.');
      return;
    }

    const parsedLoss = lossThreshold.trim() ? Number(lossThreshold) : null;
    if (
      parsedLoss !== null &&
      (!Number.isFinite(parsedLoss) || parsedLoss < 1 || parsedLoss > 95)
    ) {
      setFormError('Loss alert threshold must be between 1% and 95%.');
      return;
    }

    const fixedPayload = isFixed
      ? {
          annualRatePercent: Number(annualRate) || 0,
          startDate: new Date(`${fixedStartDate}T00:00:00.000Z`),
          maturityDate: fixedMaturityDate ? new Date(`${fixedMaturityDate}T00:00:00.000Z`) : null,
          compoundingFrequency: compounding,
          monthlyInstallmentMinor: assetType === 'rd' && rdMonthlyMinor > 0 ? rdMonthlyMinor : null,
        }
      : null;

    const sipPayload = hasSip
      ? {
          amountMinor: sipAmountMinor,
          frequency: sipFrequency,
          dayOfMonth: Math.min(28, Math.max(1, Number(sipDay) || 5)),
          nextRunAt: new Date(`${sipNextRun}T00:00:00.000Z`),
          active: true,
          autoPostAccountId: accountId || null,
        }
      : null;

    try {
      if (isEdit) {
        await updateMutation.mutateAsync({
          name: name.trim(),
          exchange: exchange.trim().toUpperCase(),
          currency,
          accountId: accountId || null,
          notes: notes.trim(),
          fixedReturn: fixedPayload,
          sip: sipPayload,
          lossAlertThresholdPercent: parsedLoss,
          autoPostIncome,
        });
      } else {
        await createMutation.mutateAsync({
          assetType,
          symbol: symbol.trim().toUpperCase(),
          name: name.trim(),
          exchange: exchange.trim().toUpperCase(),
          quantity: parsedQty,
          avgBuyPrice,
          currency,
          accountId: accountId || null,
          notes: notes.trim(),
          fixedReturn: fixedPayload,
          sip: sipPayload,
          lossAlertThresholdPercent: parsedLoss,
          autoPostIncome,
          purchaseDate: new Date(`${purchaseDate}T00:00:00.000Z`),
          syncAccountBalance,
        });
      }
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save holding');
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `Edit ${holding?.symbol}` : 'Add Investment Holding'}
      description="Track stocks, mutual funds (AMFI scheme code), crypto, bullion, or fixed-return deposits."
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError ? (
          <div className="rounded-xl border border-loss/30 bg-loss-soft/20 px-3 py-2 text-xs text-loss">
            {formError}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FieldWrapper label="Asset Type" htmlFor="inv-asset-type" required>
            <Select
              id="inv-asset-type"
              value={assetType}
              onChange={(e) => {
                const next = e.target.value as AssetType;
                setAssetType(next);
                if (next === 'stock' || next === 'etf') setExchange('NSE');
                else if (next === 'mutual_fund') setExchange('AMFI');
                else if (next === 'crypto') setExchange('COINGECKO');
                else if (next === 'gold' || next === 'silver') setExchange('MCX');
                else setExchange('MANUAL');
              }}
              options={ASSET_OPTIONS}
              disabled={submitting || isEdit}
            />
          </FieldWrapper>

          <FieldWrapper
            label={assetType === 'mutual_fund' ? 'AMFI Scheme Code' : 'Symbol / Ticker'}
            htmlFor="inv-symbol"
            required
          >
            <Input
              id="inv-symbol"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              placeholder={
                assetType === 'mutual_fund'
                  ? 'e.g. 122639'
                  : assetType === 'crypto'
                    ? 'BTC, ETH, SOL'
                    : assetType === 'gold'
                      ? 'GOLD24K'
                      : 'TCS, RELIANCE, AAPL'
              }
              disabled={submitting || isEdit}
            />
          </FieldWrapper>

          <FieldWrapper label="Exchange / Source" htmlFor="inv-exchange">
            <Select
              id="inv-exchange"
              value={exchange}
              onChange={(e) => setExchange(e.target.value)}
              options={EXCHANGE_OPTIONS}
              disabled={submitting}
            />
          </FieldWrapper>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <FieldWrapper label="Holding Name" htmlFor="inv-name" required>
              <Input
                id="inv-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Parag Parikh Flexi Cap Direct Growth"
                disabled={submitting}
              />
            </FieldWrapper>
          </div>
          <FieldWrapper label="Currency" htmlFor="inv-currency">
            <Select
              id="inv-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              options={CURRENCY_OPTIONS}
              disabled={submitting}
            />
          </FieldWrapper>
        </div>

        {!isEdit ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FieldWrapper
              label={
                assetType === 'gold' || assetType === 'silver'
                  ? 'Quantity (grams)'
                  : 'Quantity / Units'
              }
              htmlFor="inv-qty"
              required
            >
              <Input
                id="inv-qty"
                type="number"
                step="any"
                min="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                disabled={submitting}
              />
            </FieldWrapper>

            <FieldWrapper
              label={isFixed ? 'Principal / Unit Value' : 'Avg Buy Price (per unit)'}
              htmlFor="inv-avg-price"
              required
            >
              <MoneyInput
                id="inv-avg-price"
                value={avgBuyPrice}
                onChange={(v) => setAvgBuyPrice(v ?? 0)}
                currency={currency}
                disabled={submitting}
              />
            </FieldWrapper>

            <FieldWrapper label="Purchase Date" htmlFor="inv-date">
              <Input
                id="inv-date"
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                disabled={submitting}
              />
            </FieldWrapper>
          </div>
        ) : null}

        {isFixed ? (
          <div className="bg-surface-muted/30 space-y-3 rounded-xl border border-line p-3.5">
            <div className="text-xs font-semibold text-fg">
              Fixed-Return Schedule (No Live Feed)
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <FieldWrapper label="Annual Rate (%)" htmlFor="inv-fr-rate" required>
                <Input
                  id="inv-fr-rate"
                  type="number"
                  step="0.05"
                  min="0"
                  max="50"
                  value={annualRate}
                  onChange={(e) => setAnnualRate(e.target.value)}
                  disabled={submitting}
                />
              </FieldWrapper>
              <FieldWrapper label="Compounding" htmlFor="inv-fr-comp">
                <Select
                  id="inv-fr-comp"
                  value={compounding}
                  onChange={(e) => setCompounding(e.target.value as CompoundingFrequency)}
                  options={COMPOUND_OPTIONS}
                  disabled={submitting}
                />
              </FieldWrapper>
              <FieldWrapper label="Start Date" htmlFor="inv-fr-start" required>
                <Input
                  id="inv-fr-start"
                  type="date"
                  value={fixedStartDate}
                  onChange={(e) => setFixedStartDate(e.target.value)}
                  disabled={submitting}
                />
              </FieldWrapper>
              <FieldWrapper label="Maturity Date" htmlFor="inv-fr-mat">
                <Input
                  id="inv-fr-mat"
                  type="date"
                  value={fixedMaturityDate}
                  onChange={(e) => setFixedMaturityDate(e.target.value)}
                  disabled={submitting}
                />
              </FieldWrapper>
            </div>
            {assetType === 'rd' ? (
              <FieldWrapper label="Monthly RD Installment" htmlFor="inv-rd-pmt">
                <MoneyInput
                  id="inv-rd-pmt"
                  value={rdMonthlyMinor}
                  onChange={(v) => setRdMonthlyMinor(v ?? 0)}
                  currency={currency}
                  disabled={submitting}
                />
              </FieldWrapper>
            ) : null}
          </div>
        ) : null}

        {/* SIP Tracker */}
        <div className="bg-surface-muted/30 space-y-3 rounded-xl border border-line p-3.5">
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <div>
              <span className="block text-xs font-semibold text-fg">
                Enable SIP Tracker & Reminders
              </span>
              <span className="text-[11px] text-fg-muted">
                Receive upcoming SIP due alerts and quick one-click installment logging
              </span>
            </div>
            <input
              type="checkbox"
              checked={hasSip}
              onChange={(e) => setHasSip(e.target.checked)}
              className="h-4 w-4 rounded accent-accent"
            />
          </label>
          {hasSip ? (
            <div className="grid grid-cols-1 gap-3 border-t border-line pt-2 sm:grid-cols-4">
              <FieldWrapper label="SIP Amount" htmlFor="inv-sip-amt">
                <MoneyInput
                  id="inv-sip-amt"
                  value={sipAmountMinor}
                  onChange={(v) => setSipAmountMinor(v ?? 0)}
                  currency={currency}
                  disabled={submitting}
                />
              </FieldWrapper>
              <FieldWrapper label="Frequency" htmlFor="inv-sip-freq">
                <Select
                  id="inv-sip-freq"
                  value={sipFrequency}
                  onChange={(e) => setSipFrequency(e.target.value as SipFrequency)}
                  options={SIP_FREQ_OPTIONS}
                  disabled={submitting}
                />
              </FieldWrapper>
              <FieldWrapper label="Day of Month (1–28)" htmlFor="inv-sip-day">
                <Input
                  id="inv-sip-day"
                  type="number"
                  min="1"
                  max="28"
                  value={sipDay}
                  onChange={(e) => setSipDay(e.target.value)}
                  disabled={submitting}
                />
              </FieldWrapper>
              <FieldWrapper label="Next Due Date" htmlFor="inv-sip-next">
                <Input
                  id="inv-sip-next"
                  type="date"
                  value={sipNextRun}
                  onChange={(e) => setSipNextRun(e.target.value)}
                  disabled={submitting}
                />
              </FieldWrapper>
            </div>
          ) : null}
        </div>

        {/* Account, Loss Alert & Auto-Post Income */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FieldWrapper label="Linked Account" htmlFor="inv-account">
            <Select
              id="inv-account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              options={accountOptions}
              disabled={submitting}
            />
          </FieldWrapper>

          <FieldWrapper
            label="Loss Alert Threshold (% drop)"
            htmlFor="inv-loss-alert"
            hint="Optional email & in-app alert if price falls below avg cost by this %"
          >
            <Input
              id="inv-loss-alert"
              type="number"
              step="0.5"
              min="1"
              max="95"
              placeholder="e.g. 10"
              value={lossThreshold}
              onChange={(e) => setLossThreshold(e.target.value)}
              disabled={submitting}
            />
          </FieldWrapper>
        </div>

        <div className="flex flex-col gap-3 text-xs text-fg-muted sm:flex-row sm:items-center">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={autoPostIncome}
              onChange={(e) => setAutoPostIncome(e.target.checked)}
              className="h-4 w-4 rounded accent-accent"
            />
            <span>Auto-post dividends & interest to personal Income</span>
          </label>
          {!isEdit && accountId ? (
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={syncAccountBalance}
                onChange={(e) => setSyncAccountBalance(e.target.checked)}
                className="h-4 w-4 rounded accent-accent"
              />
              <span>Deduct initial cost from linked account</span>
            </label>
          ) : null}
        </div>

        <FieldWrapper label="Notes (optional)" htmlFor="inv-notes">
          <Input
            id="inv-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Brokerage folio, investment thesis, lock-in period..."
            disabled={submitting}
          />
        </FieldWrapper>

        <div className="flex items-center justify-end gap-2 border-t border-line pt-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            {isEdit ? 'Save Changes' : 'Add Holding'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
