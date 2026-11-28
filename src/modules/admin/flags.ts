import { featureFlagService } from '@/lib/feature-flags';
import type { FeatureFlagsDTO } from './schema';

/**
 * Loads global feature flags via the unified featureFlagService (delegated for admin compatibility).
 */
export async function getEffectiveFeatureFlags(): Promise<FeatureFlagsDTO> {
  return featureFlagService.getAll();
}

export async function invalidateFeatureFlagsCache(): Promise<void> {
  await featureFlagService.invalidate();
}
