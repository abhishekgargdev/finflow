import { getEnv } from '@/config/env';
import { ADMIN_LIMITS, DEFAULT_FEATURE_FLAGS } from '@/constants/admin';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@/constants/cache';
import { ForbiddenError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { connectToDatabase } from '@/lib/mongoose';
import { cacheDelete, cacheGet, cacheSet } from '@/lib/redis';
import { FeatureFlagsModel } from '@/modules/admin/model';
import type { FeatureFlagsDTO } from '@/modules/admin/schema';

export interface UnifiedFeatureFlags extends FeatureFlagsDTO {
  fxMultiCurrency: boolean;
  backgroundJobs: boolean;
  smartCapture: boolean;
  insightsStudio: boolean;
  householdSharing: boolean;
}

export type FeatureFlagKey = keyof Pick<
  UnifiedFeatureFlags,
  | 'showPricingPage'
  | 'signupsOpen'
  | 'aiEnabled'
  | 'maintenanceMode'
  | 'fxMultiCurrency'
  | 'backgroundJobs'
  | 'smartCapture'
  | 'insightsStudio'
  | 'householdSharing'
>;

function buildDefaultFlags(): UnifiedFeatureFlags {
  const env = getEnv();
  return {
    showPricingPage: env.NEXT_PUBLIC_SHOW_PRICING,
    signupsOpen: DEFAULT_FEATURE_FLAGS.signupsOpen,
    aiEnabled: DEFAULT_FEATURE_FLAGS.aiEnabled,
    maintenanceMode: DEFAULT_FEATURE_FLAGS.maintenanceMode,
    maintenanceMessage: DEFAULT_FEATURE_FLAGS.maintenanceMessage,
    fxMultiCurrency: true,
    backgroundJobs: true,
    smartCapture: true,
    insightsStudio: true,
    householdSharing: false,
    updatedBy: null,
    updatedAt: new Date(0).toISOString(),
  };
}

/**
 * Unified feature flag service backing admin toggles, API guards, and navigation visibility.
 */
export const featureFlagService = {
  async getAll(): Promise<UnifiedFeatureFlags> {
    const cached = await cacheGet<UnifiedFeatureFlags>(CACHE_KEYS.FEATURE_FLAGS_ALL());
    if (cached) {
      return cached;
    }

    const legacyCached = await cacheGet<FeatureFlagsDTO>(ADMIN_LIMITS.FEATURE_FLAGS_CACHE_KEY);
    const defaults = buildDefaultFlags();
    if (legacyCached) {
      return { ...defaults, ...legacyCached };
    }

    try {
      await connectToDatabase();
      const doc = await FeatureFlagsModel.findOne({ key: 'global' }).lean().exec();
      const resolved: UnifiedFeatureFlags = doc
        ? {
            ...defaults,
            showPricingPage: doc.showPricingPage,
            signupsOpen: doc.signupsOpen,
            aiEnabled: doc.aiEnabled,
            maintenanceMode: doc.maintenanceMode,
            maintenanceMessage: doc.maintenanceMessage || DEFAULT_FEATURE_FLAGS.maintenanceMessage,
            updatedBy: doc.updatedBy ?? null,
            updatedAt:
              doc.updatedAt instanceof Date
                ? doc.updatedAt.toISOString()
                : new Date().toISOString(),
          }
        : defaults;

      await Promise.all([
        cacheSet(CACHE_KEYS.FEATURE_FLAGS_ALL(), resolved, CACHE_TTL_SECONDS.FEATURE_FLAGS),
        cacheSet(
          ADMIN_LIMITS.FEATURE_FLAGS_CACHE_KEY,
          resolved,
          ADMIN_LIMITS.FEATURE_FLAGS_CACHE_TTL_SECONDS,
        ),
      ]);
      return resolved;
    } catch (error) {
      logger.warn('Could not load feature flags from MongoDB; using defaults', { error });
      return defaults;
    }
  },

  async isEnabled(flag: FeatureFlagKey): Promise<boolean> {
    const flags = await this.getAll();
    return Boolean(flags[flag]);
  },

  async assertEnabled(flag: FeatureFlagKey, message?: string): Promise<void> {
    const enabled = await this.isEnabled(flag);
    if (!enabled) {
      throw new ForbiddenError(message ?? `Feature "${flag}" is currently disabled`);
    }
  },

  async invalidate(): Promise<void> {
    await cacheDelete(CACHE_KEYS.FEATURE_FLAGS_ALL(), ADMIN_LIMITS.FEATURE_FLAGS_CACHE_KEY);
  },
};
