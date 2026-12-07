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

export function SecurityShieldIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const a11y = useA11ySvgProps(alt, decorative, 'Cryptographic security shield protection');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-shield`} x1="40" y1="24" x2="120" y2="132" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-gain)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-gain-soft)" />
      <path
        d="M80 26L122 42V76C122 103 104 123 80 134C56 123 38 103 38 76V42L80 26Z"
        fill="var(--ff-surface)"
        stroke={`url(#${uid}-shield)`}
        strokeWidth="3"
      />
      <path
        d="M80 38L110 50V76C110 96 97 111 80 120C63 111 50 96 50 76V50L80 38Z"
        fill="var(--ff-accent-soft)"
      />
      <path
        d="M66 78L75.5 87.5L96 67"
        stroke="var(--ff-gain)"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MobilePwaPhoneIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const a11y = useA11ySvgProps(alt, decorative, 'Installable mobile Progressive Web App screen');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-scr`} x1="46" y1="24" x2="114" y2="136" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-info)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-accent-soft)" />
      <rect x="46" y="22" width="68" height="116" rx="16" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="2" />
      <rect x="68" y="28" width="24" height="4" rx="2" fill="var(--ff-fg-muted)" fillOpacity="0.4" />
      <rect x="54" y="40" width="52" height="34" rx="8" fill={`url(#${uid}-scr)`} />
      <rect x="54" y="82" width="24" height="22" rx="6" fill="var(--ff-gain-soft)" stroke="var(--ff-gain)" strokeOpacity="0.4" />
      <rect x="82" y="82" width="24" height="22" rx="6" fill="var(--ff-surface-subtle)" />
      <rect x="54" y="110" width="52" height="14" rx="6" fill="var(--ff-surface-subtle)" />
      <circle cx="80" cy="131" r="2.5" fill="var(--ff-fg-muted)" fillOpacity="0.45" />
    </svg>
  );
}

export function EmailEnvelopeIllustration({
  alt,
  decorative,
  size = 'md',
  animated = true,
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const prefersReduced = useReducedMotion();
  const shouldAnimate = animated && !prefersReduced;
  const a11y = useA11ySvgProps(alt, decorative, 'Encrypted email recovery message envelope');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-env`} x1="26" y1="44" x2="134" y2="118" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-info)" />
          <stop offset="100%" stopColor="var(--ff-accent)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-info-soft)" />
      <motion.g
        animate={shouldAnimate ? { y: [0, -3, 0] } : undefined}
        transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
      >
        <rect x="26" y="44" width="108" height="74" rx="14" fill="var(--ff-surface)" stroke={`url(#${uid}-env)`} strokeWidth="2.2" />
        <path d="M30 48L80 86L130 48" stroke={`url(#${uid}-env)`} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M32 114L62 84M128 114L98 84" stroke="var(--ff-border-strong)" strokeWidth="1.6" strokeLinecap="round" />
      </motion.g>
    </svg>
  );
}

export function EnvelopeCheckIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const a11y = useA11ySvgProps(alt, decorative, 'Verified email confirmation envelope with check badge');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-ec`} x1="24" y1="46" x2="124" y2="116" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-gain)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-gain-soft)" />
      <rect x="24" y="46" width="104" height="72" rx="14" fill="var(--ff-surface)" stroke={`url(#${uid}-ec)`} strokeWidth="2" />
      <path d="M28 50L76 86L124 50" stroke="var(--ff-accent)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="118" cy="108" r="20" fill="var(--ff-gain)" />
      <path d="M110 108L116 114L127 102" stroke="var(--ff-surface)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function KeyLockIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const a11y = useA11ySvgProps(alt, decorative, 'Password reset key and vault lock');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-key`} x1="36" y1="36" x2="124" y2="124" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-info)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-accent-soft)" />
      <rect x="40" y="68" width="66" height="54" rx="12" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="2" />
      <path d="M54 68V52C54 41.5 62.5 33 73 33C83.5 33 92 41.5 92 52V68" stroke={`url(#${uid}-key)`} strokeWidth="5" strokeLinecap="round" />
      <circle cx="112" cy="94" r="18" fill={`url(#${uid}-key)`} />
      <circle cx="112" cy="94" r="6" fill="var(--ff-surface)" />
      <path d="M72 95V105" stroke="var(--ff-accent)" strokeWidth="4" strokeLinecap="round" />
      <circle cx="72" cy="90" r="5" fill="var(--ff-accent)" />
    </svg>
  );
}

export function RocketGrowthIllustration({
  alt,
  decorative,
  size = 'md',
  animated = true,
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const prefersReduced = useReducedMotion();
  const shouldAnimate = animated && !prefersReduced;
  const a11y = useA11ySvgProps(alt, decorative, 'Financial workspace launch rocket illustration');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-rkt`} x1="56" y1="28" x2="104" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-gain)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-accent-soft)" />
      <motion.g
        animate={shouldAnimate ? { y: [2, -3, 2] } : undefined}
        transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut' }}
      >
        <path d="M56 96L42 110V88L56 76V96Z" fill="var(--ff-info)" />
        <path d="M104 96L118 110V88L104 76V96Z" fill="var(--ff-info)" />
        <path d="M80 26C96 42 104 64 104 92V106H56V92C56 64 64 42 80 26Z" fill="var(--ff-surface)" stroke={`url(#${uid}-rkt)`} strokeWidth="2.4" />
        <circle cx="80" cy="68" r="11" fill={`url(#${uid}-rkt)`} />
        <circle cx="80" cy="68" r="5" fill="var(--ff-surface)" />
        <path d="M72 112L80 130L88 112H72Z" fill="var(--ff-warning)" />
      </motion.g>
    </svg>
  );
}

export function ShieldPhoneIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const a11y = useA11ySvgProps(alt, decorative, 'Two-factor authenticator phone and security shield');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-sp`} x1="78" y1="54" x2="126" y2="122" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-gain)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-gain-soft)" />
      <rect x="40" y="26" width="60" height="106" rx="14" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="2" />
      <rect x="52" y="42" width="36" height="12" rx="4" fill="var(--ff-accent-soft)" />
      <circle cx="58" cy="70" r="4" fill="var(--ff-accent)" />
      <circle cx="70" cy="70" r="4" fill="var(--ff-accent)" />
      <circle cx="82" cy="70" r="4" fill="var(--ff-accent)" />
      <path d="M104 54L130 64V88C130 105 119 118 104 126C89 118 78 105 78 88V64L104 54Z" fill={`url(#${uid}-sp)`} />
      <path d="M95 88L101 94L114 81" stroke="var(--ff-surface)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function LockedIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const a11y = useA11ySvgProps(alt, decorative, 'Account temporarily locked security padlock');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <circle cx="80" cy="80" r="64" fill="var(--ff-warning-soft)" />
      <path d="M56 70V54C56 40.7 66.7 30 80 30C93.3 30 104 40.7 104 54V70" stroke="var(--ff-warning)" strokeWidth="6" strokeLinecap="round" />
      <rect x="38" y="68" width="84" height="62" rx="16" fill="var(--ff-surface)" stroke="var(--ff-warning)" strokeWidth="2.2" />
      <circle cx="80" cy="95" r="9" fill="var(--ff-warning)" />
      <path d="M80 104V114" stroke="var(--ff-warning)" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function ClockExpiredIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const a11y = useA11ySvgProps(alt, decorative, 'Session timeout clock illustration');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <circle cx="80" cy="80" r="64" fill="var(--ff-warning-soft)" />
      <circle cx="80" cy="80" r="46" fill="var(--ff-surface)" stroke="var(--ff-warning)" strokeWidth="3" />
      <circle cx="80" cy="80" r="36" stroke="var(--ff-border)" strokeWidth="1.5" strokeDasharray="4 4" />
      <path d="M80 54V80L98 92" stroke="var(--ff-accent)" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="80" cy="80" r="4.5" fill="var(--ff-warning)" />
    </svg>
  );
}
