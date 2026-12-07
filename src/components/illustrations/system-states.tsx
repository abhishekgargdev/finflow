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

export function SuccessCheckIllustration({
  alt,
  decorative,
  size = 'md',
  animated = true,
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const prefersReduced = useReducedMotion();
  const shouldAnimate = animated && !prefersReduced;
  const a11y = useA11ySvgProps(alt, decorative, 'Operation completed successfully');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-ok`} x1="34" y1="34" x2="126" y2="126" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-gain)" />
          <stop offset="100%" stopColor="var(--ff-accent)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-gain-soft)" />
      <circle cx="80" cy="80" r="46" fill={`url(#${uid}-ok)`} />
      <motion.path
        d="M58 80L73 95L103 65"
        stroke="var(--ff-surface)"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={shouldAnimate ? { pathLength: 0 } : undefined}
        animate={shouldAnimate ? { pathLength: 1 } : undefined}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      />
    </svg>
  );
}

export function EmptyBoxIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const a11y = useA11ySvgProps(alt, decorative, 'Empty workspace container');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <circle cx="80" cy="80" r="64" fill="var(--ff-surface-subtle)" />
      <path d="M36 62L80 42L124 62V106L80 126L36 106V62Z" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.8" />
      <path d="M36 62L80 82L124 62" stroke="var(--ff-accent)" strokeWidth="1.8" />
      <path d="M80 82V126" stroke="var(--ff-border-strong)" strokeWidth="1.8" />
      <path d="M26 54L36 62L80 42L70 34L26 54Z" fill="var(--ff-accent-soft)" stroke="var(--ff-accent)" strokeOpacity="0.4" />
      <path d="M134 54L124 62L80 42L90 34L134 54Z" fill="var(--ff-info-soft)" stroke="var(--ff-info)" strokeOpacity="0.4" />
    </svg>
  );
}

export function SearchNotFoundIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const a11y = useA11ySvgProps(alt, decorative, 'No matching search results or page not found');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-lens`} x1="42" y1="42" x2="104" y2="104" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-info)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-accent-soft)" />
      <circle cx="72" cy="72" r="32" fill="var(--ff-surface)" stroke={`url(#${uid}-lens)`} strokeWidth="4" />
      <path d="M96 96L124 124" stroke={`url(#${uid}-lens)`} strokeWidth="6" strokeLinecap="round" />
      <path d="M62 64C62 60 66 57 72 57C78 57 82 60 82 65C82 69 72 71 72 76M72 84V85" stroke="var(--ff-accent)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function OfflineIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const a11y = useA11ySvgProps(alt, decorative, 'Offline mode with local queue enabled');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <circle cx="80" cy="80" r="64" fill="var(--ff-warning-soft)" />
      <path d="M40 68C62 48 98 48 120 68" stroke="var(--ff-fg-muted)" strokeOpacity="0.45" strokeWidth="4" strokeLinecap="round" />
      <path d="M54 84C68 72 92 72 106 84" stroke="var(--ff-fg-muted)" strokeOpacity="0.6" strokeWidth="4" strokeLinecap="round" />
      <circle cx="80" cy="106" r="7" fill="var(--ff-warning)" />
      <path d="M36 116L124 44" stroke="var(--ff-warning)" strokeWidth="4.5" strokeLinecap="round" />
    </svg>
  );
}

export function ServerErrorIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const a11y = useA11ySvgProps(alt, decorative, 'Temporary server or data loading error');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <circle cx="80" cy="80" r="64" fill="var(--ff-loss-soft)" />
      <rect x="34" y="40" width="92" height="32" rx="10" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.6" />
      <rect x="34" y="84" width="92" height="32" rx="10" fill="var(--ff-surface)" stroke="var(--ff-loss)" strokeWidth="1.8" />
      <circle cx="52" cy="56" r="4" fill="var(--ff-gain)" />
      <circle cx="52" cy="100" r="4" fill="var(--ff-loss)" />
      <rect x="66" y="53" width="44" height="6" rx="3" fill="var(--ff-fg-muted)" fillOpacity="0.35" />
      <rect x="66" y="97" width="44" height="6" rx="3" fill="var(--ff-loss)" fillOpacity="0.55" />
      <circle cx="114" cy="110" r="16" fill="var(--ff-loss)" />
      <path d="M114 102V111M114 116V117" stroke="var(--ff-surface)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function MaintenanceIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const a11y = useA11ySvgProps(alt, decorative, 'Scheduled system maintenance in progress');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-mnt`} x1="38" y1="38" x2="122" y2="122" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-info)" />
          <stop offset="100%" stopColor="var(--ff-accent)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-info-soft)" />
      <circle cx="80" cy="80" r="42" fill="var(--ff-surface)" stroke={`url(#${uid}-mnt)`} strokeWidth="2.5" strokeDasharray="8 6" />
      <path
        d="M66 94L96 64M92 54C96 50 103 50 108 54L100 62L106 68L114 60C118 65 118 72 114 76C109 81 101 81 96 77L68 105C65 108 60 108 57 105C54 102 54 97 57 94L85 66"
        stroke="var(--ff-accent)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ForbiddenIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const a11y = useA11ySvgProps(alt, decorative, 'Access restricted permission barrier');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <circle cx="80" cy="80" r="64" fill="var(--ff-warning-soft)" />
      <circle cx="80" cy="80" r="42" fill="var(--ff-surface)" stroke="var(--ff-warning)" strokeWidth="4" />
      <path d="M52 108L108 52" stroke="var(--ff-warning)" strokeWidth="4.5" strokeLinecap="round" />
    </svg>
  );
}
