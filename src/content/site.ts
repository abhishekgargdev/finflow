import { ROUTES, type AppRoute } from '@/constants/routes';

export interface PublicNavLink {
  label: string;
  href: AppRoute;
  requiresPricingFlag?: boolean;
}

export interface FooterColumn {
  title: string;
  links: readonly { label: string; href: string; requiresPricingFlag?: boolean }[];
}

export interface SocialLinkItem {
  label: string;
  href: string;
  handle: string;
}

/**
 * Feature flag controlling visibility of the public Pricing route and links.
 * Set NEXT_PUBLIC_SHOW_PRICING=false to hide pricing and redirect /pricing to /features.
 */
export function isPricingEnabled(): boolean {
  return process.env.NEXT_PUBLIC_SHOW_PRICING !== 'false';
}

export const PUBLIC_NAV_LINKS: readonly PublicNavLink[] = [
  { label: 'Features', href: ROUTES.FEATURES },
  { label: 'How it works', href: ROUTES.HOW_IT_WORKS },
  { label: 'Pricing', href: ROUTES.PRICING, requiresPricingFlag: true },
  { label: 'Security', href: ROUTES.SECURITY },
  { label: 'FAQ', href: ROUTES.FAQ },
] as const;

export const FOOTER_COLUMNS: readonly FooterColumn[] = [
  {
    title: 'Product',
    links: [
      { label: 'Features', href: ROUTES.FEATURES },
      { label: 'How it works', href: ROUTES.HOW_IT_WORKS },
      { label: 'Pricing', href: ROUTES.PRICING, requiresPricingFlag: true },
      { label: 'Security', href: ROUTES.SECURITY },
      { label: 'Changelog', href: ROUTES.CHANGELOG },
    ],
  },
  {
    title: 'Resources',
    links: [
      { label: 'Blog', href: ROUTES.BLOG },
      { label: 'FAQ', href: ROUTES.FAQ },
      { label: 'RSS Feed', href: '/blog/rss.xml' },
      { label: 'Contact', href: ROUTES.CONTACT },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About FinFlow', href: ROUTES.ABOUT },
      { label: 'Privacy Policy', href: ROUTES.PRIVACY },
      { label: 'Terms of Service', href: ROUTES.TERMS },
      { label: 'Cookie Policy', href: ROUTES.COOKIES },
    ],
  },
] as const;

// TODO-VERIFY: confirm production social profile URLs
export const SOCIAL_LINKS: readonly SocialLinkItem[] = [
  { label: 'GitHub', href: 'https://github.com/finflow-app', handle: 'FinFlow on GitHub' },
  { label: 'X', href: 'https://x.com/finflowapp', handle: 'FinFlow on X' },
  { label: 'LinkedIn', href: 'https://linkedin.com/company/finflow-app', handle: 'FinFlow on LinkedIn' },
] as const;

export const SITE_META = {
  brandName: 'FinFlow',
  tagline: 'Private personal finance workspace with integer-accurate ledgers, portfolio analytics, and offline capture.',
  supportEmail: 'support@finflow.app', // TODO-VERIFY: confirm production support inbox
  copyrightOwner: 'FinFlow', // TODO-VERIFY: confirm legal entity name
} as const;
