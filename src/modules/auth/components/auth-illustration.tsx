'use client';

import {
  Illustration,
  IllustrationFrame,
  type IllustrationFrameTone,
  type IllustrationKey,
} from '@/components/illustrations';
import type { AuthIllustrationKind } from '@/content/auth';
import { cn } from '@/lib/utils';

export interface AuthIllustrationProps {
  kind: AuthIllustrationKind;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const ILLUSTRATION_MAP: Record<AuthIllustrationKind, IllustrationKey> = {
  walletShield: 'wallet',
  rocketGrowth: 'rocketGrowth',
  lock: 'locked',
  sparkles: 'rocketGrowth',
  mail: 'emailEnvelope',
  envelopeCheck: 'envelopeCheck',
  key: 'keyLock',
  shield: 'securityShield',
  shieldPhone: 'shieldPhone',
  check: 'successCheck',
  alert: 'locked',
  clock: 'clockExpired',
};

const TONE_MAP: Record<AuthIllustrationKind, IllustrationFrameTone> = {
  walletShield: 'accent',
  rocketGrowth: 'accent',
  lock: 'warning',
  sparkles: 'accent',
  mail: 'info',
  envelopeCheck: 'gain',
  key: 'accent',
  shield: 'gain',
  shieldPhone: 'gain',
  check: 'gain',
  alert: 'warning',
  clock: 'warning',
};

const SVG_SIZE_CLASSES = {
  sm: 'h-12 w-12',
  md: 'h-20 w-20',
  lg: 'h-24 w-24',
} as const;

/**
 * Config-driven themeable SVG illustration emblem for auth headers and terminal states.
 * Renders original FinFlow gradient artwork inside a compact soft-glow frame.
 */
export function AuthIllustration({ kind, size = 'md', className }: AuthIllustrationProps) {
  const key = ILLUSTRATION_MAP[kind];
  const tone = TONE_MAP[kind];

  return (
    <IllustrationFrame
      size="sm"
      tone={tone}
      floating={size !== 'sm'}
      className={cn('relative', className)}
    >
      <Illustration name={key} decorative className={SVG_SIZE_CLASSES[size]} />
      {kind === 'walletShield' ? (
        <span
          aria-hidden="true"
          className="absolute -bottom-1 -right-1 rounded-full bg-surface border border-gain/40 p-0.5 shadow-xs"
        >
          <Illustration name="securityShield" decorative className="h-5 w-5" />
        </span>
      ) : null}
    </IllustrationFrame>
  );
}
