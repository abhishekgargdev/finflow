import { describe, expect, it } from 'bun:test';
import {
  computeFieldDiffs,
  humanizeFieldName,
  sanitizeAuditSnapshot,
  summarizeUserAgent,
} from '../calculations';

describe('Activity audit calculations', () => {
  it('redacts sensitive secrets and tokens from audit snapshots', () => {
    const sanitized = sanitizeAuditSnapshot({
      name: 'HDFC Savings',
      passwordHash: 'bcrypt-secret',
      refreshToken: 'jwt-secret',
      twoFactorSecret: 'totp-secret',
      currentBalance: 150000,
    });

    expect(sanitized).toEqual({
      name: 'HDFC Savings',
      currentBalance: 150000,
    });
    expect(sanitized && 'passwordHash' in sanitized).toBe(false);
    expect(sanitized && 'refreshToken' in sanitized).toBe(false);
    expect(sanitized && 'twoFactorSecret' in sanitized).toBe(false);
  });

  it('computes sorted field-level diffs while ignoring unchanged and internal fields', () => {
    const diffs = computeFieldDiffs(
      {
        _id: 'abc',
        merchant: 'Swiggy',
        amount: 45000,
        notes: 'Lunch',
        updatedAt: '2026-04-01T00:00:00.000Z',
      },
      {
        _id: 'abc',
        merchant: 'Swiggy Instamart',
        amount: 52000,
        notes: 'Lunch',
        updatedAt: '2026-04-02T00:00:00.000Z',
      },
    );

    expect(diffs).toEqual([
      { field: 'amount', label: 'Amount', before: '45000', after: '52000' },
      {
        field: 'merchant',
        label: 'Merchant',
        before: 'Swiggy',
        after: 'Swiggy Instamart',
      },
    ]);
  });

  it('humanizes camelCase and snake_case keys and summarizes browser User-Agent', () => {
    expect(humanizeFieldName('currentBalance')).toBe('Current Balance');
    expect(humanizeFieldName('saved_report')).toBe('Saved Report');
    expect(
      summarizeUserAgent(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
      ),
    ).toBe('Chrome on macOS');
  });
});
