'use client';

import { useId } from 'react';
import type { AccountType } from '@/constants/accounts';
import type { AssetType } from '@/constants/investments';
import { cn } from '@/lib/utils';

export interface DomainGlyphProps {
  className?: string;
}

/**
 * Original geometric glyphs for account types — zero third-party bank brand logos.
 */
export function AccountBankGlyph({
  type,
  className = 'h-5 w-5',
}: {
  type: AccountType | string;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');

  if (type === 'cash') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <rect x="3" y="6" width="18" height="12" rx="3" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="12" cy="12" r="2.6" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    );
  }

  if (type === 'credit_card') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <rect x="2.5" y="5" width="19" height="14" rx="3" stroke="currentColor" strokeWidth="1.8" />
        <path d="M2.5 9.5H21.5" stroke="currentColor" strokeWidth="1.8" />
        <rect x="6" y="13" width="5" height="2.4" rx="1" fill="currentColor" />
      </svg>
    );
  }

  if (type === 'wallet' || type === 'upi') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-w`} x1="3" y1="5" x2="21" y2="19" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.25" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.05" />
          </linearGradient>
        </defs>
        <rect x="3" y="5" width="18" height="14" rx="3.5" fill={`url(#${uid}-w)`} stroke="currentColor" strokeWidth="1.8" />
        <rect x="14" y="9.5" width="7" height="5" rx="2" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="17" cy="12" r="1" fill="currentColor" />
      </svg>
    );
  }

  // Default bank vault columns glyph
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M12 3.5L20.5 8H3.5L12 3.5Z" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M6 11V17M10 11V17M14 11V17M18 11V17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M3.5 19.5H20.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Original geometric glyphs for investment asset classes — zero copyrighted ticker/company logos.
 */
export function InvestmentAssetGlyph({
  assetType,
  className = 'h-5 w-5',
}: {
  assetType: AssetType | string;
  className?: string;
}) {
  switch (assetType) {
    case 'mutual_fund':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M12 3.5V12L18 15.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'etf':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3.5" y="4.5" width="7" height="7" rx="2" stroke="currentColor" strokeWidth="1.7" />
          <rect x="13.5" y="4.5" width="7" height="7" rx="2" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.7" />
          <rect x="3.5" y="13.5" width="17" height="6" rx="2" stroke="currentColor" strokeWidth="1.7" />
        </svg>
      );
    case 'crypto':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M12 8V16M9 10H15M9 14H15" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'gold':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M6.5 17L8.5 10H15.5L17.5 17H6.5Z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M12 4.5V6.5M6.5 6.5L8 8M17.5 6.5L16 8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'bond':
    case 'fd':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="4.5" width="16" height="15" rx="3" stroke="currentColor" strokeWidth="1.7" />
          <path d="M8 9.5H16M8 13.5H13" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'stock':
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M4 16L9.5 10.5L13.5 13.5L20 7" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M15.5 7H20V11.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}

/**
 * Compact AI assistant orb emblem for the floating quick-chat launcher.
 */
export function AiOrbBadgeGlyph({ className }: DomainGlyphProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={cn('h-7 w-7', className)} aria-hidden="true">
      <circle cx="16" cy="16" r="12" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" />
      <ellipse cx="16" cy="16" rx="13" ry="6" transform="rotate(-24 16 16)" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.4" />
      <path
        d="M16 8.5L18 14L23.5 16L18 18L16 23.5L14 18L8.5 16L14 14L16 8.5Z"
        fill="currentColor"
      />
    </svg>
  );
}
