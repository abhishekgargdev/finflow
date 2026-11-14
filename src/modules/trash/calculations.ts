import {
  TRASH_EXPIRING_SOON_DAYS,
  TRASH_RETENTION_DAYS,
  type TrashEntityType,
} from '@/constants/trash';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface TrashRetentionStatus {
  purgeAt: Date;
  daysRemaining: number;
  isExpiringSoon: boolean;
  isExpired: boolean;
}

/**
 * Computes auto-purge deadline and remaining retention days for a soft-deleted record.
 */
export function computeTrashRetention(
  deletedAt: Date,
  now: Date = new Date(),
  retentionDays: number = TRASH_RETENTION_DAYS,
): TrashRetentionStatus {
  const purgeAt = new Date(deletedAt.getTime() + retentionDays * MS_PER_DAY);
  const diffMs = purgeAt.getTime() - now.getTime();
  const isExpired = diffMs <= 0;
  const daysRemaining = isExpired ? 0 : Math.ceil(diffMs / MS_PER_DAY);
  const isExpiringSoon = daysRemaining <= TRASH_EXPIRING_SOON_DAYS;

  return {
    purgeAt,
    daysRemaining,
    isExpiringSoon,
    isExpired,
  };
}

/**
 * Computes the UTC cutoff timestamp before which soft-deleted records are eligible for auto-purge.
 */
export function computeTrashPurgeCutoff(
  now: Date = new Date(),
  retentionDays: number = TRASH_RETENTION_DAYS,
): Date {
  return new Date(now.getTime() - retentionDays * MS_PER_DAY);
}

/**
 * Aggregates counts per entity type and expiring-soon count for Trash overview KPIs.
 */
export function summarizeTrashItems(
  items: ReadonlyArray<{ entity: TrashEntityType; isExpiringSoon: boolean }>,
): {
  totalDeleted: number;
  expiringSoonCount: number;
  countsByEntity: Partial<Record<TrashEntityType, number>>;
} {
  const countsByEntity: Partial<Record<TrashEntityType, number>> = {};
  let expiringSoonCount = 0;

  for (const item of items) {
    countsByEntity[item.entity] = (countsByEntity[item.entity] ?? 0) + 1;
    if (item.isExpiringSoon) {
      expiringSoonCount += 1;
    }
  }

  return {
    totalDeleted: items.length,
    expiringSoonCount,
    countsByEntity,
  };
}
