'use client';

import { motion, useReducedMotion } from 'motion/react';
import { useId } from 'react';
import { cn } from '@/lib/utils';
import { ILLUSTRATION_SIZE_CLASSES, type IllustrationProps } from './types';

function useA11ySvgProps(alt: string | undefined, decorative: boolean | undefined, fallback: string) {
  const isDecorative = decorative === true || alt === '';
  if (isDecorative) {
    return { 'aria-hidden': true as const };
  }
  return {
    role: 'img' as const,
    'aria-label': alt || fallback,
  };
}

export function HeroDashboardIllustration({
  alt,
  decorative,
  size = 'xl',
  animated = true,
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const prefersReduced = useReducedMotion();
  const shouldAnimate = animated && !prefersReduced;
  const a11y = useA11ySvgProps(alt, decorative, 'FinFlow personal finance dashboard overview');

  return (
    <svg
      viewBox="0 0 320 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(size === 'xl' ? 'w-full h-auto max-w-[360px]' : ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-panel`} x1="16" y1="16" x2="304" y2="204" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-surface)" />
          <stop offset="100%" stopColor="var(--ff-surface-subtle)" />
        </linearGradient>
        <linearGradient id={`${uid}-accent`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-gain)" />
        </linearGradient>
        <linearGradient id={`${uid}-area`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--ff-accent)" stopOpacity="0.34" />
          <stop offset="100%" stopColor="var(--ff-accent)" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect x="16" y="18" width="288" height="184" rx="18" fill={`url(#${uid}-panel)`} stroke="var(--ff-border-strong)" strokeWidth="1.5" />
      <rect x="32" y="34" width="110" height="10" rx="5" fill="var(--ff-fg-muted)" fillOpacity="0.28" />
      <rect x="32" y="52" width="144" height="18" rx="6" fill="var(--ff-fg)" fillOpacity="0.86" />
      <rect x="218" y="36" width="70" height="24" rx="8" fill="var(--ff-gain-soft)" stroke="var(--ff-gain)" strokeOpacity="0.35" />
      <path d="M230 51L237 44L243 48L252 40" stroke="var(--ff-gain)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />

      <path
        d="M32 146C62 142 78 118 106 122C134 126 154 96 184 98C212 100 232 76 284 70V162H32V146Z"
        fill={`url(#${uid}-area)`}
      />
      <motion.path
        d="M32 146C62 142 78 118 106 122C134 126 154 96 184 98C212 100 232 76 284 70"
        stroke={`url(#${uid}-accent)`}
        strokeWidth="3"
        strokeLinecap="round"
        initial={shouldAnimate ? { pathLength: 0.2, opacity: 0.5 } : undefined}
        animate={shouldAnimate ? { pathLength: 1, opacity: 1 } : undefined}
        transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
      />

      <rect x="32" y="170" width="74" height="18" rx="6" fill="var(--ff-surface)" stroke="var(--ff-border)" />
      <rect x="116" y="170" width="74" height="18" rx="6" fill="var(--ff-surface)" stroke="var(--ff-border)" />
      <rect x="200" y="170" width="88" height="18" rx="6" fill="var(--ff-accent-soft)" />
      <circle cx="284" cy="70" r="5" fill="var(--ff-gain)" />
    </svg>
  );
}

export function WalletIllustration({
  alt,
  decorative,
  size = 'md',
  animated = true,
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const prefersReduced = useReducedMotion();
  const shouldAnimate = animated && !prefersReduced;
  const a11y = useA11ySvgProps(alt, decorative, 'Multi-currency digital wallet illustration');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-card`} x1="28" y1="24" x2="128" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-info)" />
        </linearGradient>
        <linearGradient id={`${uid}-body`} x1="22" y1="54" x2="138" y2="134" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-surface)" />
          <stop offset="100%" stopColor="var(--ff-surface-subtle)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-accent-soft)" />
      <motion.rect
        x="38"
        y="30"
        width="84"
        height="52"
        rx="12"
        fill={`url(#${uid}-card)`}
        animate={shouldAnimate ? { y: [0, -3, 0] } : undefined}
        transition={{ duration: 3.8, repeat: Infinity, ease: 'easeInOut' }}
      />
      <rect x="48" y="42" width="22" height="14" rx="4" fill="var(--ff-surface)" fillOpacity="0.4" />
      <rect x="24" y="54" width="112" height="76" rx="16" fill={`url(#${uid}-body)`} stroke="var(--ff-border-strong)" strokeWidth="1.5" />
      <rect x="96" y="78" width="42" height="28" rx="9" fill="var(--ff-surface-subtle)" stroke="var(--ff-accent)" strokeWidth="1.5" />
      <circle cx="110" cy="92" r="4.5" fill="var(--ff-accent)" />
      <rect x="38" y="74" width="42" height="8" rx="4" fill="var(--ff-fg)" fillOpacity="0.22" />
      <rect x="38" y="90" width="28" height="6" rx="3" fill="var(--ff-gain)" fillOpacity="0.7" />
    </svg>
  );
}

export function BankIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const a11y = useA11ySvgProps(alt, decorative, 'Bank institution vault and ledger columns');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-roof`} x1="26" y1="26" x2="134" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-info)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-info-soft)" />
      <path d="M80 28L134 56H26L80 28Z" fill={`url(#${uid}-roof)`} />
      <circle cx="80" cy="45" r="5" fill="var(--ff-surface)" />
      <rect x="30" y="58" width="100" height="10" rx="4" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.2" />
      <rect x="38" y="72" width="14" height="44" rx="4" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.2" />
      <rect x="62" y="72" width="14" height="44" rx="4" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.2" />
      <rect x="86" y="72" width="14" height="44" rx="4" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.2" />
      <rect x="110" y="72" width="14" height="44" rx="4" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.2" />
      <rect x="26" y="118" width="108" height="12" rx="5" fill="var(--ff-surface-subtle)" stroke="var(--ff-border-strong)" strokeWidth="1.5" />
    </svg>
  );
}

export function CashIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const a11y = useA11ySvgProps(alt, decorative, 'Cash banknotes and coin balance illustration');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-note`} x1="24" y1="46" x2="128" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-gain)" />
          <stop offset="100%" stopColor="var(--ff-accent)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-gain-soft)" />
      <rect x="32" y="42" width="96" height="58" rx="12" transform="rotate(-6 32 42)" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.4" />
      <rect x="26" y="54" width="98" height="60" rx="12" fill={`url(#${uid}-note)`} />
      <rect x="34" y="62" width="82" height="44" rx="8" stroke="var(--ff-surface)" strokeOpacity="0.45" strokeWidth="1.4" />
      <circle cx="75" cy="84" r="12" fill="var(--ff-surface)" fillOpacity="0.92" />
      <path d="M70 79H80M70 84H79M74 79C77 79 79 81 79 84C79 87 76 89 72 89L79 93" stroke="var(--ff-gain)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="118" cy="108" r="18" fill="var(--ff-surface)" stroke="var(--ff-warning)" strokeWidth="2" />
      <circle cx="118" cy="108" r="11" fill="var(--ff-warning-soft)" />
    </svg>
  );
}

export function IncomeIllustration({
  alt,
  decorative,
  size = 'md',
  animated = true,
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const prefersReduced = useReducedMotion();
  const shouldAnimate = animated && !prefersReduced;
  const a11y = useA11ySvgProps(alt, decorative, 'Upward income inflow illustration');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-bars`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--ff-gain)" />
          <stop offset="100%" stopColor="var(--ff-accent)" stopOpacity="0.7" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-gain-soft)" />
      <rect x="28" y="38" width="104" height="88" rx="16" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.5" />
      <rect x="44" y="88" width="14" height="24" rx="4" fill="var(--ff-gain)" fillOpacity="0.35" />
      <rect x="66" y="74" width="14" height="38" rx="4" fill="var(--ff-gain)" fillOpacity="0.65" />
      <rect x="88" y="60" width="14" height="52" rx="4" fill={`url(#${uid}-bars)`} />
      <motion.g
        animate={shouldAnimate ? { y: [2, -2, 2] } : undefined}
        transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
      >
        <circle cx="114" cy="56" r="16" fill="var(--ff-gain)" />
        <path d="M114 63V49M114 49L108 55M114 49L120 55" stroke="var(--ff-surface)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </motion.g>
    </svg>
  );
}

export function ExpenseIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const a11y = useA11ySvgProps(alt, decorative, 'Expense receipt and spending breakdown illustration');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-pill`} x1="42" y1="92" x2="108" y2="110" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-loss)" />
          <stop offset="100%" stopColor="var(--ff-warning)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-loss-soft)" />
      <path
        d="M42 32C42 28.6863 44.6863 26 48 26H112C115.314 26 118 28.6863 118 32V128L108 121L98 128L88 121L78 128L68 121L58 128L42 119V32Z"
        fill="var(--ff-surface)"
        stroke="var(--ff-border-strong)"
        strokeWidth="1.5"
      />
      <rect x="54" y="42" width="44" height="8" rx="4" fill="var(--ff-fg)" fillOpacity="0.7" />
      <rect x="54" y="58" width="52" height="6" rx="3" fill="var(--ff-fg-muted)" fillOpacity="0.3" />
      <rect x="54" y="70" width="38" height="6" rx="3" fill="var(--ff-fg-muted)" fillOpacity="0.3" />
      <rect x="54" y="88" width="52" height="16" rx="8" fill={`url(#${uid}-pill)`} />
      <circle cx="118" cy="108" r="16" fill="var(--ff-loss)" />
      <path d="M118 101V115M118 115L112 109M118 115L124 109" stroke="var(--ff-surface)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CategoryIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const a11y = useA11ySvgProps(alt, decorative, 'Organized spending and income category tiles');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-a`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-info)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-accent-soft)" />
      <rect x="30" y="30" width="44" height="44" rx="12" fill={`url(#${uid}-a)`} />
      <circle cx="52" cy="52" r="10" fill="var(--ff-surface)" fillOpacity="0.9" />
      <rect x="86" y="30" width="44" height="44" rx="12" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.5" />
      <rect x="98" y="42" width="20" height="20" rx="6" fill="var(--ff-gain)" />
      <rect x="30" y="86" width="44" height="44" rx="12" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.5" />
      <rect x="42" y="98" width="20" height="20" rx="10" fill="var(--ff-warning)" />
      <rect x="86" y="86" width="44" height="44" rx="12" fill="var(--ff-surface-subtle)" stroke="var(--ff-accent)" strokeWidth="1.5" />
      <path d="M108 98V118M98 108H118" stroke="var(--ff-accent)" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}
