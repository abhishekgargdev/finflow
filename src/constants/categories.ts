export const CATEGORY_TYPES = ['income', 'expense'] as const;
export type CategoryType = (typeof CATEGORY_TYPES)[number];
export type ExtendedCategoryType = CategoryType | 'transfer';

export const CATEGORY_ICON_KEYS = [
  'utensils',
  'shopping-cart',
  'home',
  'car',
  'fuel',
  'zap',
  'wifi',
  'shopping-bag',
  'heart-pulse',
  'shield-check',
  'graduation-cap',
  'film',
  'plane',
  'landmark',
  'trending-up',
  'gift',
  'heart',
  'repeat',
  'folder',
  'briefcase',
  'building-2',
  'laptop',
  'percent',
  'pie-chart',
  'key-round',
  'rotate-ccw',
  'wallet',
  'credit-card',
  'piggy-bank',
  'tag',
  'coffee',
  'dumbbell',
] as const;

export type CategoryIconKey = (typeof CATEGORY_ICON_KEYS)[number];

export interface CategoryIconMeta {
  key: CategoryIconKey;
  label: string;
  keywords: string;
}

export const CATEGORY_ICON_OPTIONS: readonly CategoryIconMeta[] = [
  { key: 'utensils', label: 'Food & Dining', keywords: 'restaurant meal eat' },
  { key: 'shopping-cart', label: 'Groceries', keywords: 'supermarket basket market' },
  { key: 'home', label: 'Rent & Home', keywords: 'house apartment housing' },
  { key: 'car', label: 'Transport', keywords: 'cab taxi metro commute' },
  { key: 'fuel', label: 'Fuel', keywords: 'petrol diesel gas station' },
  { key: 'zap', label: 'Bills & Utilities', keywords: 'electricity power water' },
  { key: 'wifi', label: 'Mobile & Internet', keywords: 'broadband telecom recharge' },
  { key: 'shopping-bag', label: 'Shopping', keywords: 'clothes retail apparel' },
  { key: 'heart-pulse', label: 'Health', keywords: 'medical hospital doctor pharmacy' },
  { key: 'shield-check', label: 'Insurance', keywords: 'term health policy cover' },
  { key: 'graduation-cap', label: 'Education', keywords: 'school college courses books' },
  { key: 'film', label: 'Entertainment', keywords: 'movies ott games' },
  { key: 'plane', label: 'Travel', keywords: 'flights hotel vacation' },
  { key: 'landmark', label: 'EMI & Loans', keywords: 'bank mortgage loan installment' },
  { key: 'trending-up', label: 'Investments', keywords: 'sip mutual fund stocks' },
  { key: 'gift', label: 'Gifts & Donations', keywords: 'charity festival present' },
  { key: 'heart', label: 'Personal Care', keywords: 'salon grooming wellness' },
  { key: 'repeat', label: 'Subscriptions', keywords: 'recurring membership saas' },
  { key: 'folder', label: 'Other', keywords: 'misc general uncategorized' },
  { key: 'briefcase', label: 'Salary', keywords: 'payroll wages job' },
  { key: 'building-2', label: 'Business', keywords: 'revenue company enterprise' },
  { key: 'laptop', label: 'Freelance', keywords: 'consulting contract gig' },
  { key: 'percent', label: 'Interest', keywords: 'fd savings bank yield' },
  { key: 'pie-chart', label: 'Dividend', keywords: 'equity payout returns' },
  { key: 'key-round', label: 'Rental', keywords: 'property tenant lease' },
  { key: 'rotate-ccw', label: 'Refund', keywords: 'cashback reimbursement return' },
  { key: 'wallet', label: 'Cash & Wallet', keywords: 'upi cash purse' },
  { key: 'credit-card', label: 'Card', keywords: 'credit debit payment' },
  { key: 'piggy-bank', label: 'Savings', keywords: 'goal emergency fund' },
  { key: 'tag', label: 'Tag', keywords: 'label group' },
  { key: 'coffee', label: 'Coffee & Snacks', keywords: 'cafe tea bakery' },
  { key: 'dumbbell', label: 'Fitness', keywords: 'gym workout sports' },
] as const;

export const CATEGORY_COLOR_KEYS = [
  'sky',
  'emerald',
  'amber',
  'rose',
  'indigo',
  'teal',
  'cyan',
  'violet',
  'orange',
  'pink',
  'lime',
  'slate',
] as const;

export type CategoryTone = (typeof CATEGORY_COLOR_KEYS)[number];

export interface CategoryColorOption {
  key: CategoryTone;
  label: string;
  swatchClass: string;
  softBgClass: string;
  textClass: string;
  ringStrokeClass: string;
}

export const CATEGORY_COLOR_OPTIONS: readonly CategoryColorOption[] = [
  {
    key: 'sky',
    label: 'Sky',
    swatchClass: 'bg-sky-500',
    softBgClass: 'bg-sky-500/12',
    textClass: 'text-sky-600 dark:text-sky-400',
    ringStrokeClass: 'stroke-sky-500',
  },
  {
    key: 'emerald',
    label: 'Emerald',
    swatchClass: 'bg-emerald-500',
    softBgClass: 'bg-emerald-500/12',
    textClass: 'text-emerald-600 dark:text-emerald-400',
    ringStrokeClass: 'stroke-emerald-500',
  },
  {
    key: 'amber',
    label: 'Amber',
    swatchClass: 'bg-amber-500',
    softBgClass: 'bg-amber-500/12',
    textClass: 'text-amber-600 dark:text-amber-400',
    ringStrokeClass: 'stroke-amber-500',
  },
  {
    key: 'rose',
    label: 'Rose',
    swatchClass: 'bg-rose-500',
    softBgClass: 'bg-rose-500/12',
    textClass: 'text-rose-600 dark:text-rose-400',
    ringStrokeClass: 'stroke-rose-500',
  },
  {
    key: 'indigo',
    label: 'Indigo',
    swatchClass: 'bg-indigo-500',
    softBgClass: 'bg-indigo-500/12',
    textClass: 'text-indigo-600 dark:text-indigo-400',
    ringStrokeClass: 'stroke-indigo-500',
  },
  {
    key: 'teal',
    label: 'Teal',
    swatchClass: 'bg-teal-500',
    softBgClass: 'bg-teal-500/12',
    textClass: 'text-teal-600 dark:text-teal-400',
    ringStrokeClass: 'stroke-teal-500',
  },
  {
    key: 'cyan',
    label: 'Cyan',
    swatchClass: 'bg-cyan-500',
    softBgClass: 'bg-cyan-500/12',
    textClass: 'text-cyan-600 dark:text-cyan-400',
    ringStrokeClass: 'stroke-cyan-500',
  },
  {
    key: 'violet',
    label: 'Violet',
    swatchClass: 'bg-violet-500',
    softBgClass: 'bg-violet-500/12',
    textClass: 'text-violet-600 dark:text-violet-400',
    ringStrokeClass: 'stroke-violet-500',
  },
  {
    key: 'orange',
    label: 'Orange',
    swatchClass: 'bg-orange-500',
    softBgClass: 'bg-orange-500/12',
    textClass: 'text-orange-600 dark:text-orange-400',
    ringStrokeClass: 'stroke-orange-500',
  },
  {
    key: 'pink',
    label: 'Pink',
    swatchClass: 'bg-pink-500',
    softBgClass: 'bg-pink-500/12',
    textClass: 'text-pink-600 dark:text-pink-400',
    ringStrokeClass: 'stroke-pink-500',
  },
  {
    key: 'lime',
    label: 'Lime',
    swatchClass: 'bg-lime-500',
    softBgClass: 'bg-lime-500/12',
    textClass: 'text-lime-600 dark:text-lime-400',
    ringStrokeClass: 'stroke-lime-500',
  },
  {
    key: 'slate',
    label: 'Slate',
    swatchClass: 'bg-slate-500',
    softBgClass: 'bg-slate-500/12',
    textClass: 'text-slate-600 dark:text-slate-400',
    ringStrokeClass: 'stroke-slate-500',
  },
] as const;

export const CATEGORY_COLOR_MAP: Record<CategoryTone, CategoryColorOption> = Object.fromEntries(
  CATEGORY_COLOR_OPTIONS.map((option) => [option.key, option]),
) as Record<CategoryTone, CategoryColorOption>;

export function getCategoryColorOption(color: string): CategoryColorOption {
  const normalized = color.toLowerCase() as CategoryTone;
  return CATEGORY_COLOR_MAP[normalized] ?? CATEGORY_COLOR_MAP.slate;
}

export interface CategoryDefinition {
  id: string;
  name: string;
  type: ExtendedCategoryType;
  icon: CategoryIconKey;
  tone: CategoryTone;
  sortOrder: number;
}

export const CATEGORY_LIMITS = {
  MAX_DEPTH: 2,
  MAX_NAME_LENGTH: 48,
  MIN_NAME_LENGTH: 2,
  BUDGET_WARNING_PERCENT: 75,
  BUDGET_EXCEEDED_PERCENT: 100,
} as const;

/**
 * India-tailored default expense categories seeded for new workspaces.
 */
export const DEFAULT_EXPENSE_CATEGORIES: readonly CategoryDefinition[] = [
  { id: 'food', name: 'Food', type: 'expense', icon: 'utensils', tone: 'amber', sortOrder: 1 },
  { id: 'groceries', name: 'Groceries', type: 'expense', icon: 'shopping-cart', tone: 'lime', sortOrder: 2 },
  { id: 'rent', name: 'Rent', type: 'expense', icon: 'home', tone: 'sky', sortOrder: 3 },
  { id: 'transport', name: 'Transport', type: 'expense', icon: 'car', tone: 'indigo', sortOrder: 4 },
  { id: 'fuel', name: 'Fuel', type: 'expense', icon: 'fuel', tone: 'orange', sortOrder: 5 },
  { id: 'bills-utilities', name: 'Bills and Utilities', type: 'expense', icon: 'zap', tone: 'cyan', sortOrder: 6 },
  { id: 'mobile-internet', name: 'Mobile and Internet', type: 'expense', icon: 'wifi', tone: 'sky', sortOrder: 7 },
  { id: 'shopping', name: 'Shopping', type: 'expense', icon: 'shopping-bag', tone: 'rose', sortOrder: 8 },
  { id: 'health', name: 'Health', type: 'expense', icon: 'heart-pulse', tone: 'emerald', sortOrder: 9 },
  { id: 'insurance', name: 'Insurance', type: 'expense', icon: 'shield-check', tone: 'teal', sortOrder: 10 },
  { id: 'education', name: 'Education', type: 'expense', icon: 'graduation-cap', tone: 'indigo', sortOrder: 11 },
  { id: 'entertainment', name: 'Entertainment', type: 'expense', icon: 'film', tone: 'violet', sortOrder: 12 },
  { id: 'travel', name: 'Travel', type: 'expense', icon: 'plane', tone: 'teal', sortOrder: 13 },
  { id: 'emi-loans', name: 'EMI and Loans', type: 'expense', icon: 'landmark', tone: 'rose', sortOrder: 14 },
  { id: 'investments', name: 'Investments', type: 'expense', icon: 'trending-up', tone: 'emerald', sortOrder: 15 },
  { id: 'gifts-donations', name: 'Gifts and Donations', type: 'expense', icon: 'gift', tone: 'pink', sortOrder: 16 },
  { id: 'personal-care', name: 'Personal Care', type: 'expense', icon: 'heart', tone: 'pink', sortOrder: 17 },
  { id: 'subscriptions', name: 'Subscriptions', type: 'expense', icon: 'repeat', tone: 'violet', sortOrder: 18 },
  { id: 'expense-other', name: 'Other', type: 'expense', icon: 'folder', tone: 'slate', sortOrder: 19 },
] as const;

/**
 * India-tailored default income categories seeded for new workspaces.
 */
export const DEFAULT_INCOME_CATEGORIES: readonly CategoryDefinition[] = [
  { id: 'salary', name: 'Salary', type: 'income', icon: 'briefcase', tone: 'emerald', sortOrder: 1 },
  { id: 'business', name: 'Business', type: 'income', icon: 'building-2', tone: 'sky', sortOrder: 2 },
  { id: 'freelance', name: 'Freelance', type: 'income', icon: 'laptop', tone: 'teal', sortOrder: 3 },
  { id: 'interest', name: 'Interest', type: 'income', icon: 'percent', tone: 'cyan', sortOrder: 4 },
  { id: 'dividend', name: 'Dividend', type: 'income', icon: 'pie-chart', tone: 'indigo', sortOrder: 5 },
  { id: 'rental', name: 'Rental', type: 'income', icon: 'key-round', tone: 'amber', sortOrder: 6 },
  { id: 'refund', name: 'Refund', type: 'income', icon: 'rotate-ccw', tone: 'lime', sortOrder: 7 },
  { id: 'gift', name: 'Gift', type: 'income', icon: 'gift', tone: 'pink', sortOrder: 8 },
  { id: 'income-other', name: 'Other', type: 'income', icon: 'folder', tone: 'slate', sortOrder: 9 },
] as const;

export const DEFAULT_TRANSFER_CATEGORY: CategoryDefinition = {
  id: 'transfer',
  name: 'Account Transfer',
  type: 'transfer',
  icon: 'repeat',
  tone: 'slate',
  sortOrder: 99,
};

export const ALL_DEFAULT_CATEGORIES: readonly CategoryDefinition[] = [
  ...DEFAULT_EXPENSE_CATEGORIES,
  ...DEFAULT_INCOME_CATEGORIES,
  DEFAULT_TRANSFER_CATEGORY,
];

const LEGACY_CATEGORY_ALIASES: Record<string, CategoryDefinition> = {
  'food-dining': DEFAULT_EXPENSE_CATEGORIES[0],
  housing: DEFAULT_EXPENSE_CATEGORIES[2],
  utilities: DEFAULT_EXPENSE_CATEGORIES[5],
  dividends: DEFAULT_INCOME_CATEGORIES[4],
  gifts: DEFAULT_INCOME_CATEGORIES[7],
};

export const CATEGORY_MAP: Record<string, CategoryDefinition> = {
  ...LEGACY_CATEGORY_ALIASES,
  ...Object.fromEntries(ALL_DEFAULT_CATEGORIES.map((category) => [category.id, category])),
};
