import type { ExtendedCategoryType } from '@/constants/categories';

export interface SampleLedgerRow {
  id: string;
  title: string;
  account: string;
  categoryId: string;
  type: ExtendedCategoryType;
  /** Stored strictly as integer minor units (paise) */
  amountMinor: number;
  occurredAt: string;
  status: 'cleared' | 'pending';
}

export interface SampleCashflowPoint {
  month: string;
  inflowMinor: number;
  outflowMinor: number;
}

export const SAMPLE_KPI_SUMMARY = {
  netWorthMinor: 248_500_000,
  netWorthDelta: 6.4,
  monthlyInflowMinor: 18_500_000,
  monthlyInflowDelta: 4.2,
  monthlyOutflowMinor: 7_420_000,
  monthlyOutflowDelta: -3.1,
  savingsRatePercent: 59.9,
  savingsRateDelta: 2.8,
} as const;

export const SAMPLE_CASHFLOW_SERIES: readonly SampleCashflowPoint[] = [
  { month: 'Jul', inflowMinor: 16_200_000, outflowMinor: 8_100_000 },
  { month: 'Aug', inflowMinor: 17_100_000, outflowMinor: 7_950_000 },
  { month: 'Sep', inflowMinor: 16_800_000, outflowMinor: 8_420_000 },
  { month: 'Oct', inflowMinor: 17_900_000, outflowMinor: 7_680_000 },
  { month: 'Nov', inflowMinor: 18_200_000, outflowMinor: 7_850_000 },
  { month: 'Dec', inflowMinor: 18_500_000, outflowMinor: 7_420_000 },
] as const;

export const SAMPLE_LEDGER_ROWS: readonly SampleLedgerRow[] = [
  {
    id: 'tx-101',
    title: 'Monthly Product Engineering Salary',
    account: 'HDFC Primary Savings',
    categoryId: 'salary',
    type: 'income',
    amountMinor: 16_500_000,
    occurredAt: '2026-12-01T09:00:00.000Z',
    status: 'cleared',
  },
  {
    id: 'tx-102',
    title: 'Apartment Lease — Indiranagar',
    account: 'HDFC Primary Savings',
    categoryId: 'housing',
    type: 'expense',
    amountMinor: 3_800_000,
    occurredAt: '2026-12-02T06:30:00.000Z',
    status: 'cleared',
  },
  {
    id: 'tx-103',
    title: 'Quarterly Nifty 50 Index Dividend',
    account: 'Zerodha Demat Linked',
    categoryId: 'dividends',
    type: 'income',
    amountMinor: 1_240_000,
    occurredAt: '2026-12-04T11:15:00.000Z',
    status: 'cleared',
  },
  {
    id: 'tx-104',
    title: 'Whole Foods & Weekly Groceries',
    account: 'ICICI Sapphiro Card',
    categoryId: 'food-dining',
    type: 'expense',
    amountMinor: 645_000,
    occurredAt: '2026-12-05T14:20:00.000Z',
    status: 'cleared',
  },
  {
    id: 'tx-105',
    title: 'Electricity & Fiber Broadband',
    account: 'HDFC Primary Savings',
    categoryId: 'utilities',
    type: 'expense',
    amountMinor: 318_000,
    occurredAt: '2026-12-06T08:10:00.000Z',
    status: 'cleared',
  },
  {
    id: 'tx-106',
    title: 'Design Advisory Sprint Invoice',
    account: 'Current Business Account',
    categoryId: 'freelance',
    type: 'income',
    amountMinor: 2_000_000,
    occurredAt: '2026-12-07T16:40:00.000Z',
    status: 'cleared',
  },
  {
    id: 'tx-107',
    title: 'Bengaluru Airport Cab & Fuel',
    account: 'ICICI Sapphiro Card',
    categoryId: 'transport',
    type: 'expense',
    amountMinor: 425_000,
    occurredAt: '2026-12-08T10:05:00.000Z',
    status: 'cleared',
  },
  {
    id: 'tx-108',
    title: 'Annual Health Club Membership',
    account: 'ICICI Sapphiro Card',
    categoryId: 'health',
    type: 'expense',
    amountMinor: 1_250_000,
    occurredAt: '2026-12-09T12:30:00.000Z',
    status: 'pending',
  },
  {
    id: 'tx-109',
    title: 'Flight Booking — Goa Weekend',
    account: 'Axis Atlas Credit',
    categoryId: 'travel',
    type: 'expense',
    amountMinor: 982_000,
    occurredAt: '2026-12-10T07:50:00.000Z',
    status: 'pending',
  },
] as const;
