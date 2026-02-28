import { ROUTES, type AppRoute } from '@/constants/routes';

export type AuthPageKey =
  | 'login'
  | 'signup'
  | 'forgotPassword'
  | 'resetPassword'
  | 'verifyEmail'
  | 'twoFactor'
  | 'accountLocked'
  | 'sessionExpired';

export type AuthIllustrationKind =
  | 'walletShield'
  | 'rocketGrowth'
  | 'lock'
  | 'sparkles'
  | 'mail'
  | 'envelopeCheck'
  | 'key'
  | 'shield'
  | 'shieldPhone'
  | 'check'
  | 'alert'
  | 'clock';

export interface AuthTrustHighlight {
  id: string;
  icon: 'shield-check' | 'lock' | 'smartphone';
  title: string;
  detail: string;
}

export interface AuthPageCopyConfig {
  heroHeadline: string;
  heroSubheadline: string;
  cardTitle: string;
  cardSubtitle: string;
  illustration: AuthIllustrationKind;
  maxWidth: 'md' | 'lg';
}

export interface AuthPreviewSnapshot {
  label: string;
  netWorthValue: number;
  netWorthPrefix: string;
  netWorthChangeLabel: string;
  savingsRateLabel: string;
  allocations: readonly {
    label: string;
    percent: number;
    tone: 'accent' | 'gain' | 'warning';
  }[];
  budgetRing: {
    label: string;
    usedPercent: number;
    remainingText: string;
  };
  insightBubble: string;
  alertChip: string;
}

export const AUTH_BRAND_TRUST_HIGHLIGHTS: readonly AuthTrustHighlight[] = [
  {
    id: 'session-security',
    icon: 'shield-check',
    title: 'Zero-leak session security',
    detail: 'HttpOnly encrypted cookies, single-use refresh rotation, and sliding-window lockouts.',
  },
  {
    id: 'minor-unit-ledger',
    icon: 'lock',
    title: 'Integer minor-unit ledger',
    detail: 'Exact paise and cent arithmetic inside atomic database transactions for every balance.',
  },
  {
    id: 'offline-pwa',
    icon: 'smartphone',
    title: 'Installable offline PWA',
    detail: 'Queue expenses offline and access instant financial command shortcuts from any screen.',
  },
] as const;

/**
 * Sample workspace preview rendered inside the left desktop brand panel.
 * Clearly labeled as a product preview — never presented as live user data.
 */
export const AUTH_PREVIEW_SNAPSHOT: AuthPreviewSnapshot = {
  label: 'Live Preview',
  netWorthValue: 2485000,
  netWorthPrefix: '₹',
  netWorthChangeLabel: '+12.4% YoY',
  savingsRateLabel: '59.9% saved',
  allocations: [
    { label: 'Equity & MF', percent: 58, tone: 'gain' },
    { label: 'Cash & Bank', percent: 28, tone: 'accent' },
    { label: 'Gold & Debt', percent: 14, tone: 'warning' },
  ],
  budgetRing: {
    label: 'Monthly Budget',
    usedPercent: 68,
    remainingText: '32% buffer left',
  },
  insightBubble: 'Recurring subscriptions trimmed by 14% this cycle.',
  alertChip: 'Electricity bill auto-matched for Friday',
};

export const AUTH_PAGE_COPY: Record<AuthPageKey, AuthPageCopyConfig> = {
  login: {
    heroHeadline: 'Welcome back to your money command center',
    heroSubheadline:
      'Review multi-currency cash flow, budgets, investments, and net worth inside one private workspace.',
    cardTitle: 'Sign in to FinFlow',
    cardSubtitle: 'Enter your credentials or continue securely with Google.',
    illustration: 'walletShield',
    maxWidth: 'md',
  },
  signup: {
    heroHeadline: 'Take control of every rupee',
    heroSubheadline:
      'Start with smart default categories, a starter Cash account, and exact minor-unit accounting.',
    cardTitle: 'Create your workspace',
    cardSubtitle: 'Set up your private FinFlow ledger in two quick steps.',
    illustration: 'rocketGrowth',
    maxWidth: 'lg',
  },
  forgotPassword: {
    heroHeadline: 'Recover access safely',
    heroSubheadline:
      'Reset tokens are cryptographically hashed, single-use, and expire automatically after 30 minutes.',
    cardTitle: 'Reset your password',
    cardSubtitle: 'Enter your account email and we will send a single-use recovery link.',
    illustration: 'mail',
    maxWidth: 'md',
  },
  resetPassword: {
    heroHeadline: 'Choose a strong new password',
    heroSubheadline:
      'Completing a password reset immediately revokes all older active sessions across devices.',
    cardTitle: 'Set a new password',
    cardSubtitle: 'Pick a strong password meeting every security check below.',
    illustration: 'key',
    maxWidth: 'md',
  },
  verifyEmail: {
    heroHeadline: 'One tap to confirm your email',
    heroSubheadline:
      'Confirming your email activates password recovery, bill reminders, and security alerts.',
    cardTitle: 'Verify your email',
    cardSubtitle: 'Open the 24-hour verification link in your inbox or request a fresh one.',
    illustration: 'envelopeCheck',
    maxWidth: 'md',
  },
  twoFactor: {
    heroHeadline: 'Extra protection for your finances',
    heroSubheadline:
      'Time-based one-time codes (RFC 6238) and recovery codes keep your connected ledger safe.',
    cardTitle: 'Two-factor verification',
    cardSubtitle: 'Enter the 6-digit code from your authenticator app to continue.',
    illustration: 'shieldPhone',
    maxWidth: 'md',
  },
  accountLocked: {
    heroHeadline: 'Account protection active',
    heroSubheadline:
      'Automatic lockouts defend your financial workspace from repeated failed sign-in attempts.',
    cardTitle: 'Account temporarily locked',
    cardSubtitle: 'Too many unsuccessful sign-in attempts triggered a brief security cooldown.',
    illustration: 'lock',
    maxWidth: 'md',
  },
  sessionExpired: {
    heroHeadline: 'Pick up right where you left off',
    heroSubheadline:
      'For your protection, idle sessions rotate and expire automatically after inactivity.',
    cardTitle: 'Your session expired',
    cardSubtitle: 'Sign in again to resume working securely in your FinFlow workspace.',
    illustration: 'clock',
    maxWidth: 'md',
  },
};

export interface AuthLegalLink {
  label: string;
  href: AppRoute;
}

export const AUTH_LEGAL_LINKS: readonly AuthLegalLink[] = [
  { label: 'Privacy', href: ROUTES.PRIVACY },
  { label: 'Terms', href: ROUTES.TERMS },
  { label: 'Security', href: ROUTES.SECURITY },
  { label: 'Support', href: ROUTES.CONTACT },
] as const;

export const AUTH_SUPPORT_STATEMENT =
  'Protected with encrypted httpOnly sessions, per-user isolation, and integer minor-unit ledgers.';
