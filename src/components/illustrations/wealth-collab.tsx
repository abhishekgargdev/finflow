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

export function GroupSplitIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const a11y = useA11ySvgProps(alt, decorative, 'Shared group expense splitting illustration');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-hub`} x1="60" y1="60" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-gain)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-accent-soft)" />
      <path d="M52 54L80 80M108 54L80 80M52 108L80 80M108 108L80 80" stroke="var(--ff-accent)" strokeOpacity="0.45" strokeWidth="2.2" strokeDasharray="4 4" />
      <circle cx="48" cy="50" r="14" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.5" />
      <circle cx="48" cy="46" r="4.5" fill="var(--ff-accent)" />
      <path d="M40 57C42 53 54 53 56 57" stroke="var(--ff-accent)" strokeWidth="2" strokeLinecap="round" />

      <circle cx="112" cy="50" r="14" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.5" />
      <circle cx="112" cy="46" r="4.5" fill="var(--ff-gain)" />
      <path d="M104 57C106 53 118 53 120 57" stroke="var(--ff-gain)" strokeWidth="2" strokeLinecap="round" />

      <circle cx="48" cy="110" r="14" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.5" />
      <circle cx="48" cy="106" r="4.5" fill="var(--ff-info)" />
      <path d="M40 117C42 113 54 113 56 117" stroke="var(--ff-info)" strokeWidth="2" strokeLinecap="round" />

      <circle cx="112" cy="110" r="14" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.5" />
      <circle cx="112" cy="106" r="4.5" fill="var(--ff-warning)" />
      <path d="M104 117C106 113 118 113 120 117" stroke="var(--ff-warning)" strokeWidth="2" strokeLinecap="round" />

      <circle cx="80" cy="80" r="18" fill={`url(#${uid}-hub)`} />
      <path d="M74 80H86M80 74V86" stroke="var(--ff-surface)" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function LendingHandshakeIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const a11y = useA11ySvgProps(alt, decorative, 'Peer lending and EMI repayment agreement');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-badge`} x1="60" y1="34" x2="100" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-gain)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-info-soft)" />
      <rect x="26" y="64" width="44" height="24" rx="12" transform="rotate(18 26 64)" fill="var(--ff-surface)" stroke="var(--ff-accent)" strokeWidth="1.8" />
      <rect x="86" y="78" width="44" height="24" rx="12" transform="rotate(-18 86 78)" fill="var(--ff-surface)" stroke="var(--ff-gain)" strokeWidth="1.8" />
      <rect x="56" y="72" width="48" height="28" rx="12" fill="var(--ff-surface-subtle)" stroke="var(--ff-border-strong)" strokeWidth="1.6" />
      <path d="M68 82H92M68 90H84" stroke="var(--ff-fg)" strokeOpacity="0.6" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="80" cy="52" r="18" fill={`url(#${uid}-badge)`} />
      <path d="M72 52L77.5 57.5L88.5 46.5" stroke="var(--ff-surface)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function InvestmentGrowthIllustration({
  alt,
  decorative,
  size = 'md',
  animated = true,
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const prefersReduced = useReducedMotion();
  const shouldAnimate = animated && !prefersReduced;
  const a11y = useA11ySvgProps(alt, decorative, 'Portfolio compounding and XIRR growth trajectory');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-line`} x1="34" y1="108" x2="128" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-gain)" />
        </linearGradient>
        <linearGradient id={`${uid}-fill`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--ff-gain)" stopOpacity="0.32" />
          <stop offset="100%" stopColor="var(--ff-gain)" stopOpacity="0" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-gain-soft)" />
      <rect x="24" y="34" width="112" height="92" rx="16" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.5" />
      <path d="M36 106L62 90L82 96L122 54V114H36V106Z" fill={`url(#${uid}-fill)`} />
      <motion.path
        d="M36 106L62 90L82 96L122 54"
        stroke={`url(#${uid}-line)`}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={shouldAnimate ? { pathLength: 0.25 } : undefined}
        animate={shouldAnimate ? { pathLength: 1 } : undefined}
        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
      />
      <path d="M108 54H122V68" stroke="var(--ff-gain)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="62" cy="90" r="4" fill="var(--ff-accent)" />
      <circle cx="82" cy="96" r="4" fill="var(--ff-accent)" />
    </svg>
  );
}

export function AiOrbIllustration({
  alt,
  decorative,
  size = 'md',
  animated = true,
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const prefersReduced = useReducedMotion();
  const shouldAnimate = animated && !prefersReduced;
  const a11y = useA11ySvgProps(alt, decorative, 'Grounded AI financial advisor glowing orb');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <radialGradient id={`${uid}-core`} cx="40%" cy="35%" r="65%">
          <stop offset="0%" stopColor="var(--ff-info)" />
          <stop offset="55%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-gain)" />
        </radialGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-accent-soft)" />
      <motion.ellipse
        cx="80"
        cy="80"
        rx="50"
        ry="24"
        transform="rotate(-24 80 80)"
        stroke="var(--ff-accent)"
        strokeOpacity="0.45"
        strokeWidth="1.6"
        animate={shouldAnimate ? { rotate: [-24, -18, -24] } : undefined}
        transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
      />
      <ellipse
        cx="80"
        cy="80"
        rx="50"
        ry="24"
        transform="rotate(24 80 80)"
        stroke="var(--ff-gain)"
        strokeOpacity="0.4"
        strokeWidth="1.6"
      />
      <circle cx="80" cy="80" r="32" fill={`url(#${uid}-core)`} />
      <path
        d="M80 62L84.5 75.5L98 80L84.5 84.5L80 98L75.5 84.5L62 80L75.5 75.5L80 62Z"
        fill="var(--ff-surface)"
        fillOpacity="0.95"
      />
      <circle cx="116" cy="46" r="4" fill="var(--ff-gain)" />
      <circle cx="42" cy="114" r="3.5" fill="var(--ff-info)" />
    </svg>
  );
}

export function GoalTargetIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const a11y = useA11ySvgProps(alt, decorative, 'Savings milestone target illustration');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-ring`} x1="36" y1="36" x2="124" y2="124" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-gain)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-gain-soft)" />
      <circle cx="80" cy="80" r="46" fill="var(--ff-surface)" stroke={`url(#${uid}-ring)`} strokeWidth="6" />
      <circle cx="80" cy="80" r="28" fill="var(--ff-surface-subtle)" stroke="var(--ff-accent)" strokeWidth="4" />
      <circle cx="80" cy="80" r="10" fill="var(--ff-gain)" />
      <path d="M122 38L84 76" stroke="var(--ff-fg)" strokeWidth="3" strokeLinecap="round" />
      <path d="M114 34L122 38L126 46" stroke="var(--ff-accent)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function AssetVaultIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const a11y = useA11ySvgProps(alt, decorative, 'Physical assets and consolidated net worth vault');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-door`} x1="32" y1="32" x2="128" y2="128" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-surface)" />
          <stop offset="100%" stopColor="var(--ff-surface-subtle)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-accent-soft)" />
      <rect x="30" y="34" width="100" height="92" rx="18" fill={`url(#${uid}-door)`} stroke="var(--ff-border-strong)" strokeWidth="1.6" />
      <rect x="42" y="46" width="76" height="68" rx="12" fill="var(--ff-surface)" stroke="var(--ff-border)" strokeWidth="1.4" />
      <circle cx="80" cy="80" r="20" fill="var(--ff-accent-soft)" stroke="var(--ff-accent)" strokeWidth="2.4" />
      <path d="M80 68V92M68 80H92" stroke="var(--ff-accent)" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="80" cy="80" r="5" fill="var(--ff-gain)" />
    </svg>
  );
}
