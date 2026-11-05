export const PHYSICAL_ASSET_TYPES = [
  'property',
  'vehicle',
  'gold_physical',
  'jewellery',
  'gadget',
  'business',
  'cash_hold',
  'other',
] as const;

export type PhysicalAssetType = (typeof PHYSICAL_ASSET_TYPES)[number];

export const LIABILITY_TYPES = [
  'home_loan',
  'car_loan',
  'personal_loan',
  'credit_card',
  'other',
] as const;

export type LiabilityType = (typeof LIABILITY_TYPES)[number];

export const VALUATION_SOURCES = ['initial', 'manual', 'projected'] as const;
export type ValuationSource = (typeof VALUATION_SOURCES)[number];

export const NET_WORTH_HISTORY_RANGES = ['6m', '1y', '2y', 'all'] as const;
export type NetWorthHistoryRange = (typeof NET_WORTH_HISTORY_RANGES)[number];

export const SNAPSHOT_SOURCES = ['cron', 'manual', 'live'] as const;
export type SnapshotSource = (typeof SNAPSHOT_SOURCES)[number];

export interface PhysicalAssetTypeMeta {
  type: PhysicalAssetType;
  label: string;
  shortLabel: string;
  defaultTrend: 'appreciating' | 'depreciating' | 'neutral';
  suggestedAnnualRatePercent: number | null;
  color: string;
}

export const PHYSICAL_ASSET_TYPE_META: Record<PhysicalAssetType, PhysicalAssetTypeMeta> = {
  property: {
    type: 'property',
    label: 'Real Estate & Property',
    shortLabel: 'Property',
    defaultTrend: 'appreciating',
    suggestedAnnualRatePercent: 6,
    color: '#0EA5E9',
  },
  vehicle: {
    type: 'vehicle',
    label: 'Vehicle',
    shortLabel: 'Vehicle',
    defaultTrend: 'depreciating',
    suggestedAnnualRatePercent: 15,
    color: '#F59E0B',
  },
  gold_physical: {
    type: 'gold_physical',
    label: 'Physical Gold & Bullion',
    shortLabel: 'Physical Gold',
    defaultTrend: 'appreciating',
    suggestedAnnualRatePercent: 8,
    color: '#EAB308',
  },
  jewellery: {
    type: 'jewellery',
    label: 'Jewellery & Watches',
    shortLabel: 'Jewellery',
    defaultTrend: 'appreciating',
    suggestedAnnualRatePercent: 4,
    color: '#EC4899',
  },
  gadget: {
    type: 'gadget',
    label: 'Gadgets & Electronics',
    shortLabel: 'Gadgets',
    defaultTrend: 'depreciating',
    suggestedAnnualRatePercent: 25,
    color: '#8B5CF6',
  },
  business: {
    type: 'business',
    label: 'Private Business Equity',
    shortLabel: 'Business',
    defaultTrend: 'appreciating',
    suggestedAnnualRatePercent: 10,
    color: '#10B981',
  },
  cash_hold: {
    type: 'cash_hold',
    label: 'Physical Cash Reserve',
    shortLabel: 'Cash Hold',
    defaultTrend: 'neutral',
    suggestedAnnualRatePercent: null,
    color: '#14B8A6',
  },
  other: {
    type: 'other',
    label: 'Other Non-Market Asset',
    shortLabel: 'Other',
    defaultTrend: 'neutral',
    suggestedAnnualRatePercent: null,
    color: '#64748B',
  },
};

export interface LiabilityTypeMeta {
  type: LiabilityType;
  label: string;
  shortLabel: string;
  color: string;
}

export const LIABILITY_TYPE_META: Record<LiabilityType, LiabilityTypeMeta> = {
  home_loan: {
    type: 'home_loan',
    label: 'Home Loan / Mortgage',
    shortLabel: 'Home Loan',
    color: '#EF4444',
  },
  car_loan: {
    type: 'car_loan',
    label: 'Auto / Car Loan',
    shortLabel: 'Car Loan',
    color: '#F97316',
  },
  personal_loan: {
    type: 'personal_loan',
    label: 'Personal Loan',
    shortLabel: 'Personal Loan',
    color: '#E11D48',
  },
  credit_card: {
    type: 'credit_card',
    label: 'Credit Card Balance',
    shortLabel: 'Credit Card',
    color: '#EC4899',
  },
  other: {
    type: 'other',
    label: 'Other Liability',
    shortLabel: 'Other',
    color: '#94A3B8',
  },
};

export const NET_WORTH_ALLOCATION_COLORS = {
  accounts: '#38BDF8',
  investments: '#10B981',
  assets: '#A855F7',
  liabilities: '#EF4444',
} as const;

export const NET_WORTH_LIMITS = {
  MAX_DOCUMENTS_PER_ASSET: 10,
  MAX_VALUATION_HISTORY_ENTRIES: 120,
  VALUATION_REMINDER_INTERVAL_DAYS: 180,
  DEFAULT_HISTORY_MONTHS: 12,
  MAX_HISTORY_MONTHS: 60,
  CRON_MAX_USERS_PER_RUN: 500,
  EDUCATIONAL_DISCLAIMER: 'Educational information, not financial advice.',
} as const;
