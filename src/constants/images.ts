import type { IllustrationKey } from '@/components/illustrations/types';

export type ImageAssetKey =
  | 'heroDashboard'
  | 'aiAdvisor'
  | 'investmentsXirr'
  | 'securityVault'
  | 'mobilePwa'
  | 'blogLedgerCover'
  | 'blogXirrCover'
  | 'blogOfflinePwaCover';

export interface ImageAssetEntry {
  readonly key: ImageAssetKey;
  readonly src: string;
  readonly darkSrc?: string;
  readonly lightSrc?: string;
  readonly width: number;
  readonly height: number;
  readonly aspectRatio: string;
  readonly alt: string;
  readonly blurDataURL: string;
  readonly fallbackIllustration: IllustrationKey;
  readonly usedIn: readonly string[];
}

export const IMAGE_BUDGET_MAX_BYTES = 150 * 1024;

export const IMAGE_MANIFEST: Record<ImageAssetKey, ImageAssetEntry> = {
  heroDashboard: {
    key: 'heroDashboard',
    src: '/images/hero-dashboard-dark.webp',
    darkSrc: '/images/hero-dashboard-dark.webp',
    lightSrc: '/images/hero-dashboard-light.webp',
    width: 1200,
    height: 675,
    aspectRatio: '16 / 9',
    alt: 'FinFlow consolidated net worth, cash flow sparkline, and portfolio allocation preview',
    blurDataURL:
      'data:image/webp;base64,UklGRkIAAABXRUJQVlA4IDYAAADQAQCdASoQAAkAAwBSJYwCdAEUowwgAAD+9LEiXqB1dCq/9gxN9D4VrEIaFQJOqrAD9YwQAAA=',
    fallbackIllustration: 'heroDashboard',
    usedIn: ['/', '/features'],
  },
  aiAdvisor: {
    key: 'aiAdvisor',
    src: '/images/ai-advisor-dark.webp',
    darkSrc: '/images/ai-advisor-dark.webp',
    lightSrc: '/images/ai-advisor-light.webp',
    width: 1200,
    height: 675,
    aspectRatio: '16 / 9',
    alt: 'FinFlow grounded AI financial analysis orb with PII-redacted response cards',
    blurDataURL:
      'data:image/webp;base64,UklGRkoAAABXRUJQVlA4ID4AAADQAQCdASoQAAkAAwBSJQBOgCHw42ZqQAD++JOF+oY6LjdGRvnnDLqBF/gIPwRskef6RRZLqJNjXUFXhcAAAA==',
    fallbackIllustration: 'aiOrb',
    usedIn: ['/', '/features'],
  },
  investmentsXirr: {
    key: 'investmentsXirr',
    src: '/images/investments-xirr-dark.webp',
    darkSrc: '/images/investments-xirr-dark.webp',
    lightSrc: '/images/investments-xirr-light.webp',
    width: 1200,
    height: 675,
    aspectRatio: '16 / 9',
    alt: 'FinFlow portfolio XIRR trajectory and asset allocation chart',
    blurDataURL:
      'data:image/webp;base64,UklGRj4AAABXRUJQVlA4IDIAAABwAQCdASoQAAkAAwBSJYwCdAFAAAD+9S9/MfzVMD8lx71nZzhQxzvfmdFCMBM/lU7gAA==',
    fallbackIllustration: 'investmentGrowth',
    usedIn: ['/', '/features'],
  },
  securityVault: {
    key: 'securityVault',
    src: '/images/security-vault-dark.webp',
    darkSrc: '/images/security-vault-dark.webp',
    lightSrc: '/images/security-vault-light.webp',
    width: 1200,
    height: 675,
    aspectRatio: '16 / 9',
    alt: 'FinFlow layered cryptographic vault with HttpOnly sessions and AES-256-GCM encryption',
    blurDataURL:
      'data:image/webp;base64,UklGRjgAAABXRUJQVlA4ICwAAABwAQCdASoQAAkAAwBSJZQCdAFAAAD+9WC2XqhP/VBz3BXJy1xqVCZ/HVAAAA==',
    fallbackIllustration: 'securityShield',
    usedIn: ['/', '/security'],
  },
  mobilePwa: {
    key: 'mobilePwa',
    src: '/images/mobile-pwa-dark.webp',
    darkSrc: '/images/mobile-pwa-dark.webp',
    lightSrc: '/images/mobile-pwa-light.webp',
    width: 960,
    height: 720,
    aspectRatio: '4 / 3',
    alt: 'FinFlow installed as a standalone Progressive Web App on mobile with offline queue',
    blurDataURL:
      'data:image/webp;base64,UklGRlIAAABXRUJQVlA4IEYAAADwAQCdASoQAAwAAwBSJQBOgB6R8TWG8AAA/vnI787M2a3Ne2CPi+8FgPPbYfG/gUsfgLA7cFFVRFz80e8h6CQ22KT6hPgA',
    fallbackIllustration: 'mobilePwaPhone',
    usedIn: ['/', '/how-it-works'],
  },
  blogLedgerCover: {
    key: 'blogLedgerCover',
    src: '/images/blog-ledger-architecture.webp',
    width: 960,
    height: 540,
    aspectRatio: '16 / 9',
    alt: 'Integer minor-unit ledger architecture diagram showing zero floating-point drift',
    blurDataURL:
      'data:image/webp;base64,UklGRjQAAABXRUJQVlA4ICgAAABwAQCdASoQAAkAAwBSJYwCdAFAAAD+9ZjPejyytqu5QdfnHsIB80AA',
    fallbackIllustration: 'wallet',
    usedIn: ['/blog', '/blog/integer-minor-unit-ledgers'],
  },
  blogXirrCover: {
    key: 'blogXirrCover',
    src: '/images/blog-xirr-math.webp',
    width: 960,
    height: 540,
    aspectRatio: '16 / 9',
    alt: 'Portfolio XIRR cash-flow growth curve illustration',
    blurDataURL:
      'data:image/webp;base64,UklGRjAAAABXRUJQVlA4ICQAAABwAQCdASoQAAkAAwBSJYwCdAFAAAD+9TeH+B16ozLY9wFKEAA=',
    fallbackIllustration: 'investmentGrowth',
    usedIn: ['/blog', '/blog/understanding-portfolio-xirr'],
  },
  blogOfflinePwaCover: {
    key: 'blogOfflinePwaCover',
    src: '/images/blog-offline-pwa.webp',
    width: 960,
    height: 540,
    aspectRatio: '16 / 9',
    alt: 'Offline-first mobile PWA queue and background sync illustration',
    blurDataURL:
      'data:image/webp;base64,UklGRjQAAABXRUJQVlA4ICgAAABwAQCdASoQAAkAAwBSJYwCdAFAAAD+9WhVRFQoBkTXA6QtW10WQAAA',
    fallbackIllustration: 'mobilePwaPhone',
    usedIn: ['/blog', '/blog/offline-first-finance-pwa'],
  },
} as const;

export const IMAGE_MANIFEST_LIST: readonly ImageAssetEntry[] = Object.values(IMAGE_MANIFEST);

export const BLOG_COVER_BY_SLUG: Record<string, ImageAssetKey> = {
  'integer-minor-unit-ledgers': 'blogLedgerCover',
  'understanding-portfolio-xirr': 'blogXirrCover',
  'offline-first-finance-pwa': 'blogOfflinePwaCover',
};

export function getImageAsset(key: ImageAssetKey): ImageAssetEntry {
  return IMAGE_MANIFEST[key];
}
