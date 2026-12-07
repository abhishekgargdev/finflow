export type IllustrationKey =
  | 'heroDashboard'
  | 'wallet'
  | 'bank'
  | 'cash'
  | 'income'
  | 'expense'
  | 'category'
  | 'groupSplit'
  | 'lendingHandshake'
  | 'investmentGrowth'
  | 'aiOrb'
  | 'reports'
  | 'insightsChart'
  | 'documents'
  | 'notifications'
  | 'calendarBills'
  | 'securityShield'
  | 'mobilePwaPhone'
  | 'emailEnvelope'
  | 'envelopeCheck'
  | 'keyLock'
  | 'rocketGrowth'
  | 'shieldPhone'
  | 'clockExpired'
  | 'successCheck'
  | 'emptyBox'
  | 'searchNotFound'
  | 'offline'
  | 'serverError'
  | 'maintenance'
  | 'locked'
  | 'forbidden'
  | 'goalTarget'
  | 'assetVault'
  | 'trashBin'
  | 'activityLog'
  | 'helpGuide'
  | 'settingsGear';

export type IllustrationSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface IllustrationProps {
  /** Descriptive alternative text. Use empty string with decorative={true} for purely decorative artwork. */
  alt?: string;
  /** Marks the SVG aria-hidden when paired with adjacent heading/text. */
  decorative?: boolean;
  /** Standardized responsive dimensions matching IllustrationFrame presets. */
  size?: IllustrationSize;
  /** Enables subtle motion accents when prefers-reduced-motion is false. */
  animated?: boolean;
  /** Optional wrapper classes (sizes override default dimension classes if needed). */
  className?: string;
}

export const ILLUSTRATION_SIZE_CLASSES: Record<IllustrationSize, string> = {
  xs: 'h-12 w-12',
  sm: 'h-20 w-20',
  md: 'h-32 w-32',
  lg: 'h-44 w-44',
  xl: 'h-56 w-56',
};

export interface IllustrationMeta {
  key: IllustrationKey;
  label: string;
  category: 'finance' | 'wealth' | 'workspace' | 'auth' | 'system';
  defaultAlt: string;
}
