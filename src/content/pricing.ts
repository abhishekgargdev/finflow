import { ROUTES, type AppRoute } from '@/constants/routes';

export interface PricingPlan {
  id: 'free' | 'pro';
  name: string;
  tagline: string;
  monthlyPriceLabel: string;
  annualPriceLabel: string;
  annualSavingsNote: string;
  highlighted?: boolean;
  ctaLabel: string;
  ctaHref: AppRoute;
  features: readonly string[];
  pricingNote: string;
}

export interface PricingComparisonRow {
  feature: string;
  free: string;
  pro: string;
}

// TODO-VERIFY: confirm final Free/Pro limits, INR/USD billing rates, and payment gateway terms before launch.
export const PRICING_CONTENT = {
  kicker: 'Transparent Plans',
  title: 'Start free with every core ledger. Upgrade when you want deeper automation.',
  subtitle:
    'No ads, no selling financial behavior data, and full Excel/CSV export on every tier.',
  plans: [
    {
      id: 'free',
      name: 'Free',
      tagline: 'Everything required for accurate personal cash flow and budgeting.',
      monthlyPriceLabel: '₹0',
      annualPriceLabel: '₹0',
      annualSavingsNote: 'Free forever · No credit card required',
      ctaLabel: 'Get started free',
      ctaHref: ROUTES.SIGNUP,
      features: [
        'Unlimited expenses, income, transfers, and custom categories',
        'Up to 5 accounts, monthly budgets, and savings goals',
        'Group expense splitting and personal loan tracking',
        'Installable offline PWA with IndexedDB sync queue',
        'Manual Excel & CSV import/export anytime',
        'Standard 2FA security and encrypted sessions',
      ],
      pricingNote: 'Includes full local export and standard security controls.',
    },
    {
      id: 'pro',
      name: 'Pro',
      tagline: 'Automated syncing, live portfolio XIRR refresh, and higher AI capacity.',
      monthlyPriceLabel: '₹299',
      annualPriceLabel: '₹249',
      annualSavingsNote: '₹2,988/yr billed annually · Save 17%',
      highlighted: true,
      ctaLabel: 'Start Pro workspace',
      ctaHref: ROUTES.SIGNUP,
      features: [
        'Everything in Free, with unlimited accounts, budgets, and goals',
        'Automatic daily Google Sheets sync across all 9 formatted tabs',
        'Automated portfolio price refresh, XIRR analytics, and loss alerts',
        'Expanded AI Financial Advisor monthly quota + weekly insight reports',
        'Financial Document Vault with automated expiry email reminders',
        'Priority email support and early access to new modules',
      ],
      pricingNote: 'Cancel or switch to monthly billing anytime from Settings.',
    },
  ] as readonly PricingPlan[],
  comparison: [
    { feature: 'Expenses, Income & Transfers', free: 'Unlimited', pro: 'Unlimited' },
    { feature: 'Accounts & Wallets', free: 'Up to 5', pro: 'Unlimited' },
    { feature: 'Offline PWA & Mobile Shortcuts', free: 'Included', pro: 'Included' },
    { feature: 'Group Splits & Lending Tracker', free: 'Included', pro: 'Included' },
    { feature: 'Excel / CSV Import & Export', free: 'Included', pro: 'Included' },
    { feature: 'Google Sheets Live Sync', free: 'Manual sync', pro: 'Manual + Daily Cron' },
    { feature: 'Portfolio XIRR & Price Alerts', free: 'Basic tracking', pro: 'Automated refresh & alerts' },
    { feature: 'AI Financial Advisor', free: '25 prompts/mo', pro: '250 prompts/mo' },
    { feature: 'Document Vault & Expiry Alerts', free: 'Up to 10 files', pro: 'Unlimited + email alerts' },
  ] as readonly PricingComparisonRow[],
} as const;
