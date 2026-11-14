import { describe, expect, it } from 'bun:test';
import {
  computeTrashPurgeCutoff,
  computeTrashRetention,
  summarizeTrashItems,
} from '../calculations';

describe('Trash retention calculations', () => {
  it('computes 30-day purge date and expiring-soon flag accurately', () => {
    const now = new Date('2026-04-15T12:00:00.000Z');
    const deletedTwoDaysAgo = new Date('2026-04-13T12:00:00.000Z');
    const freshStatus = computeTrashRetention(deletedTwoDaysAgo, now, 30);

    expect(freshStatus.daysRemaining).toBe(28);
    expect(freshStatus.isExpiringSoon).toBe(false);
    expect(freshStatus.isExpired).toBe(false);
    expect(freshStatus.purgeAt.toISOString()).toBe('2026-05-13T12:00:00.000Z');

    const deletedTwentySevenDaysAgo = new Date('2026-03-19T12:00:00.000Z');
    const expiringStatus = computeTrashRetention(deletedTwentySevenDaysAgo, now, 30);
    expect(expiringStatus.daysRemaining).toBe(3);
    expect(expiringStatus.isExpiringSoon).toBe(true);
    expect(expiringStatus.isExpired).toBe(false);

    const deletedThirtyOneDaysAgo = new Date('2026-03-15T10:00:00.000Z');
    const expiredStatus = computeTrashRetention(deletedThirtyOneDaysAgo, now, 30);
    expect(expiredStatus.daysRemaining).toBe(0);
    expect(expiredStatus.isExpired).toBe(true);
  });

  it('computes exact UTC cutoff date for daily cron purge', () => {
    const now = new Date('2026-04-30T02:30:00.000Z');
    const cutoff = computeTrashPurgeCutoff(now, 30);
    expect(cutoff.toISOString()).toBe('2026-03-31T02:30:00.000Z');
  });

  it('summarizes counts by entity and expiring-soon totals', () => {
    const summary = summarizeTrashItems([
      { entity: 'expense', isExpiringSoon: true },
      { entity: 'expense', isExpiringSoon: false },
      { entity: 'asset', isExpiringSoon: true },
    ]);

    expect(summary.totalDeleted).toBe(3);
    expect(summary.expiringSoonCount).toBe(2);
    expect(summary.countsByEntity).toEqual({ expense: 2, asset: 1 });
  });
});
