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

export function ReportsIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const a11y = useA11ySvgProps(alt, decorative, 'Financial reports and spreadsheet export preview');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-hdr`} x1="36" y1="30" x2="124" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-info)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-accent-soft)" />
      <rect x="32" y="28" width="96" height="104" rx="14" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.5" />
      <rect x="44" y="40" width="72" height="16" rx="6" fill={`url(#${uid}-hdr)`} />
      <circle cx="62" cy="80" r="16" fill="var(--ff-accent-soft)" stroke="var(--ff-accent)" strokeWidth="3" />
      <path d="M62 64A16 16 0 0 1 78 80H62V64Z" fill="var(--ff-gain)" />
      <rect x="88" y="68" width="28" height="6" rx="3" fill="var(--ff-fg)" fillOpacity="0.6" />
      <rect x="88" y="80" width="22" height="6" rx="3" fill="var(--ff-fg-muted)" fillOpacity="0.35" />
      <rect x="44" y="106" width="72" height="14" rx="5" fill="var(--ff-surface-subtle)" />
    </svg>
  );
}

export function InsightsChartIllustration({
  alt,
  decorative,
  size = 'md',
  animated = true,
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const prefersReduced = useReducedMotion();
  const shouldAnimate = animated && !prefersReduced;
  const a11y = useA11ySvgProps(alt, decorative, 'Custom Insights Studio chart builder');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-col`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-info)" stopOpacity="0.45" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-info-soft)" />
      <rect x="26" y="34" width="108" height="92" rx="16" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.5" />
      <rect x="42" y="82" width="14" height="28" rx="4" fill="var(--ff-accent)" fillOpacity="0.35" />
      <rect x="64" y="68" width="14" height="42" rx="4" fill="var(--ff-accent)" fillOpacity="0.65" />
      <rect x="86" y="54" width="14" height="56" rx="4" fill={`url(#${uid}-col)`} />
      <rect x="108" y="46" width="14" height="64" rx="4" fill="var(--ff-gain)" />
      <motion.path
        d="M42 74L68 60L90 64L116 42"
        stroke="var(--ff-fg)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        animate={shouldAnimate ? { opacity: [0.65, 1, 0.65] } : undefined}
        transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
      />
    </svg>
  );
}

export function DocumentsIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const a11y = useA11ySvgProps(alt, decorative, 'Encrypted document vault and policy archive');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <circle cx="80" cy="80" r="64" fill="var(--ff-accent-soft)" />
      <rect x="44" y="28" width="76" height="94" rx="12" fill="var(--ff-surface-subtle)" stroke="var(--ff-border)" strokeWidth="1.4" />
      <rect x="34" y="38" width="78" height="94" rx="12" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.5" />
      <rect x="48" y="54" width="44" height="8" rx="4" fill="var(--ff-accent)" />
      <rect x="48" y="70" width="50" height="6" rx="3" fill="var(--ff-fg-muted)" fillOpacity="0.35" />
      <rect x="48" y="82" width="38" height="6" rx="3" fill="var(--ff-fg-muted)" fillOpacity="0.35" />
      <circle cx="110" cy="108" r="18" fill="var(--ff-gain)" />
      <path d="M103 108L108 113L118 103" stroke="var(--ff-surface)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function NotificationsIllustration({
  alt,
  decorative,
  size = 'md',
  animated = true,
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const prefersReduced = useReducedMotion();
  const shouldAnimate = animated && !prefersReduced;
  const a11y = useA11ySvgProps(alt, decorative, 'Budget and bill alert notification bell');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-bell`} x1="48" y1="36" x2="112" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-info)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-info-soft)" />
      <motion.g
        animate={shouldAnimate ? { rotate: [0, 5, -5, 0] } : undefined}
        transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
        style={{ transformOrigin: '80px 40px' }}
      >
        <path
          d="M80 34C62.3269 34 48 48.3269 48 66V88L38 102H122L112 88V66C112 48.3269 97.6731 34 80 34Z"
          fill={`url(#${uid}-bell)`}
        />
        <path d="M68 106C68 112.627 73.3726 118 80 118C86.6274 118 92 112.627 92 106H68Z" fill="var(--ff-fg)" fillOpacity="0.65" />
      </motion.g>
      <circle cx="112" cy="48" r="14" fill="var(--ff-surface)" stroke="var(--ff-gain)" strokeWidth="2.5" />
      <circle cx="112" cy="48" r="6" fill="var(--ff-gain)" />
    </svg>
  );
}

export function CalendarBillsIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const a11y = useA11ySvgProps(alt, decorative, 'Recurring bills and payment calendar illustration');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-top`} x1="28" y1="36" x2="132" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-info)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-accent-soft)" />
      <rect x="28" y="38" width="104" height="90" rx="16" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.5" />
      <path d="M28 54C28 45.1634 35.1634 38 44 38H116C124.837 38 132 45.1634 132 54V64H28V54Z" fill={`url(#${uid}-top)`} />
      <rect x="52" y="28" width="8" height="18" rx="4" fill="var(--ff-fg)" fillOpacity="0.7" />
      <rect x="100" y="28" width="8" height="18" rx="4" fill="var(--ff-fg)" fillOpacity="0.7" />
      <rect x="42" y="76" width="18" height="16" rx="4" fill="var(--ff-surface-subtle)" />
      <rect x="71" y="76" width="18" height="16" rx="4" fill="var(--ff-gain-soft)" stroke="var(--ff-gain)" strokeWidth="1.4" />
      <rect x="100" y="76" width="18" height="16" rx="4" fill="var(--ff-surface-subtle)" />
      <rect x="42" y="100" width="18" height="16" rx="4" fill="var(--ff-surface-subtle)" />
      <rect x="71" y="100" width="18" height="16" rx="4" fill="var(--ff-surface-subtle)" />
      <rect x="100" y="100" width="18" height="16" rx="4" fill="var(--ff-warning-soft)" stroke="var(--ff-warning)" strokeWidth="1.4" />
    </svg>
  );
}

export function TrashBinIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const a11y = useA11ySvgProps(alt, decorative, 'Soft-deleted items recycle trash illustration');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <circle cx="80" cy="80" r="64" fill="var(--ff-surface-subtle)" />
      <rect x="44" y="42" width="72" height="10" rx="5" fill="var(--ff-fg-muted)" fillOpacity="0.45" />
      <rect x="66" y="32" width="28" height="10" rx="4" fill="var(--ff-accent)" />
      <path d="M50 56H110L103 122C102.4 126.5 98.5 130 94 130H66C61.5 130 57.6 126.5 57 122L50 56Z" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.6" />
      <path d="M68 72V112M80 72V112M92 72V112" stroke="var(--ff-accent)" strokeOpacity="0.6" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function ActivityLogIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const a11y = useA11ySvgProps(alt, decorative, 'Chronological audit activity timeline illustration');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <circle cx="80" cy="80" r="64" fill="var(--ff-accent-soft)" />
      <rect x="30" y="30" width="100" height="100" rx="16" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.5" />
      <path d="M52 50V110" stroke="var(--ff-border-strong)" strokeWidth="2" strokeLinecap="round" />
      <circle cx="52" cy="54" r="6" fill="var(--ff-gain)" />
      <rect x="66" y="49" width="48" height="10" rx="4" fill="var(--ff-fg)" fillOpacity="0.65" />
      <circle cx="52" cy="80" r="6" fill="var(--ff-accent)" />
      <rect x="66" y="75" width="40" height="10" rx="4" fill="var(--ff-fg-muted)" fillOpacity="0.4" />
      <circle cx="52" cy="106" r="6" fill="var(--ff-info)" />
      <rect x="66" y="101" width="44" height="10" rx="4" fill="var(--ff-fg-muted)" fillOpacity="0.35" />
    </svg>
  );
}

export function HelpGuideIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const a11y = useA11ySvgProps(alt, decorative, 'FinFlow help documentation and support guide');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-book`} x1="32" y1="36" x2="128" y2="124" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-info)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-info-soft)" />
      <rect x="32" y="38" width="96" height="84" rx="14" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.5" />
      <path d="M80 38V122" stroke="var(--ff-border-strong)" strokeWidth="1.5" />
      <rect x="44" y="54" width="24" height="8" rx="4" fill={`url(#${uid}-book)`} />
      <rect x="44" y="68" width="26" height="6" rx="3" fill="var(--ff-fg-muted)" fillOpacity="0.35" />
      <rect x="44" y="80" width="20" height="6" rx="3" fill="var(--ff-fg-muted)" fillOpacity="0.35" />
      <circle cx="104" cy="76" r="14" fill="var(--ff-accent-soft)" stroke="var(--ff-accent)" strokeWidth="2" />
      <path d="M100 72C100 69.8 101.8 68 104 68C106.2 68 108 69.8 108 72C108 74 104 75 104 78M104 83V84" stroke="var(--ff-accent)" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function SettingsGearIllustration({
  alt,
  decorative,
  size = 'md',
  className,
}: IllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const a11y = useA11ySvgProps(alt, decorative, 'Workspace security and personalization preferences');

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(ILLUSTRATION_SIZE_CLASSES[size], className)}
      {...a11y}
    >
      <defs>
        <linearGradient id={`${uid}-sw`} x1="44" y1="54" x2="116" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--ff-accent)" />
          <stop offset="100%" stopColor="var(--ff-gain)" />
        </linearGradient>
      </defs>

      <circle cx="80" cy="80" r="64" fill="var(--ff-accent-soft)" />
      <rect x="30" y="34" width="100" height="92" rx="18" fill="var(--ff-surface)" stroke="var(--ff-border-strong)" strokeWidth="1.5" />
      <rect x="46" y="54" width="68" height="20" rx="10" fill={`url(#${uid}-sw)`} />
      <circle cx="104" cy="64" r="7" fill="var(--ff-surface)" />
      <rect x="46" y="88" width="68" height="20" rx="10" fill="var(--ff-surface-subtle)" stroke="var(--ff-border-strong)" strokeWidth="1.4" />
      <circle cx="56" cy="98" r="7" fill="var(--ff-accent)" />
    </svg>
  );
}
