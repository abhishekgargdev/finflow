import { describe, expect, it } from 'bun:test';
import { stripPiiForAi } from '@/lib/ai';
import { detectImageMimeFromBytes, validateReceiptBytes } from '@/lib/storage';
import { computeCreditCardMetrics } from '@/modules/accounts/calculations';
import {
  buildTopCategoryShares,
  computeDailyAverageMinor,
  computeExpenseBalanceDeltas,
  evaluateBudgetProgress,
  normalizeMerchantKey,
  normalizeToMonthlyMinor,
  resolveExpenseSummaryWindows,
} from '@/modules/expenses/calculations';
import {
  bulkExpensesSchema,
  createBudgetSchema,
  createExpenseSchema,
  smartParseExpenseSchema,
} from '@/modules/expenses/schema';

describe('Expense balance deltas & credit card impact', () => {
  it('subtracts minor units on creation and restores on soft delete', () => {
    const createDeltas = computeExpenseBalanceDeltas(null, { accountId: 'acc1', amount: 45000 });
    expect(createDeltas.get('acc1')).toBe(-45000);

    const deleteDeltas = computeExpenseBalanceDeltas({ accountId: 'acc1', amount: 45000 }, null);
    expect(deleteDeltas.get('acc1')).toBe(45000);
  });

  it('increases credit card used limit and utilization when an expense is logged', () => {
    const openingBalance = -200_000; // ₹2,000 used
    const limit = 1_000_000; // ₹10,000 credit limit
    const deltas = computeExpenseBalanceDeltas(null, { accountId: 'cc1', amount: 150_000 });
    const nextBalance = openingBalance + (deltas.get('cc1') ?? 0);

    const metrics = computeCreditCardMetrics({
      type: 'credit_card',
      currentBalance: nextBalance,
      creditLimit: limit,
      billingDay: 5,
      dueDay: 25,
    });
    expect(nextBalance).toBe(-350_000);
    expect(metrics).not.toBeNull();
    expect(metrics?.usedMinor).toBe(350_000);
    expect(metrics?.availableMinor).toBe(650_000);
    expect(metrics?.utilizationPercent).toBe(35);
  });

  it('handles amount updates on the same account and account swaps atomically', () => {
    const sameAcc = computeExpenseBalanceDeltas(
      { accountId: 'acc1', amount: 45000 },
      { accountId: 'acc1', amount: 60000 },
    );
    expect(sameAcc.get('acc1')).toBe(-15000);

    const swapped = computeExpenseBalanceDeltas(
      { accountId: 'acc1', amount: 45000 },
      { accountId: 'acc2', amount: 45000 },
    );
    expect(swapped.get('acc1')).toBe(45000);
    expect(swapped.get('acc2')).toBe(-45000);
  });
});

describe('Monthly budget threshold (80%) & exceeded (100%) evaluation', () => {
  it('stays normal below threshold and fires warning once at >=80%', () => {
    const ok = evaluateBudgetProgress({
      spentMinor: 790_000,
      limitMinor: 1_000_000,
      alertThreshold: 80,
      monthKey: '2026-08',
      thresholdAlertSentMonth: null,
      exceededAlertSentMonth: null,
    });
    expect(ok.status).toBe('none');
    expect(ok.alertToFire).toBeNull();

    const firstWarn = evaluateBudgetProgress({
      spentMinor: 820_000,
      limitMinor: 1_000_000,
      alertThreshold: 80,
      monthKey: '2026-08',
      thresholdAlertSentMonth: null,
      exceededAlertSentMonth: null,
    });
    expect(firstWarn.status).toBe('warning');
    expect(firstWarn.percentUsed).toBe(82);
    expect(firstWarn.alertToFire).toBe('warning');

    // Deduplicated within the same month
    const repeatWarn = evaluateBudgetProgress({
      spentMinor: 900_000,
      limitMinor: 1_000_000,
      alertThreshold: 80,
      monthKey: '2026-08',
      thresholdAlertSentMonth: '2026-08',
      exceededAlertSentMonth: null,
    });
    expect(repeatWarn.status).toBe('warning');
    expect(repeatWarn.alertToFire).toBeNull();
  });

  it('fires exceeded alert at 100% and resets cleanly in a new month', () => {
    const exceeded = evaluateBudgetProgress({
      spentMinor: 1_050_000,
      limitMinor: 1_000_000,
      alertThreshold: 80,
      monthKey: '2026-08',
      thresholdAlertSentMonth: '2026-08',
      exceededAlertSentMonth: null,
    });
    expect(exceeded.status).toBe('exceeded');
    expect(exceeded.overBudgetMinor).toBe(50_000);
    expect(exceeded.remainingMinor).toBe(0);
    expect(exceeded.alertToFire).toBe('exceeded');

    // Next month resets deduplication
    const nextMonth = evaluateBudgetProgress({
      spentMinor: 850_000,
      limitMinor: 1_000_000,
      alertThreshold: 80,
      monthKey: '2026-09',
      thresholdAlertSentMonth: '2026-08',
      exceededAlertSentMonth: '2026-08',
    });
    expect(nextMonth.alertToFire).toBe('warning');
  });
});

describe('Subscriptions normalization, summary windows & merchant normalization', () => {
  it('normalizes daily, weekly, monthly, and yearly recurring expenses to monthly minor units', () => {
    expect(normalizeToMonthlyMinor(10000, 'daily', 1)).toBe(300000);
    expect(normalizeToMonthlyMinor(120000, 'yearly', 1)).toBe(10000);
    expect(normalizeToMonthlyMinor(64900, 'monthly', 1)).toBe(64900);
    expect(normalizeToMonthlyMinor(50000, 'weekly', 1)).toBe(216667);
  });

  it('resolves UTC summary windows, daily average, and top category shares', () => {
    const fixedNow = new Date('2026-08-15T10:30:00.000Z');
    const windows = resolveExpenseSummaryWindows('2026-08', fixedNow);
    expect(windows.monthKey).toBe('2026-08');
    expect(windows.elapsedDaysInMonth).toBe(15);
    expect(computeDailyAverageMinor(1_500_000, windows.elapsedDaysInMonth)).toBe(100_000);

    const shares = buildTopCategoryShares(
      [
        { categoryId: 'c1', categoryName: 'Food', totalMinor: 600_000, count: 12 },
        { categoryId: 'c2', categoryName: 'Rent', totalMinor: 900_000, count: 1 },
      ],
      1_500_000,
    );
    expect(shares[0]?.categoryName).toBe('Rent');
    expect(shares[0]?.sharePercent).toBe(60);
    expect(shares[1]?.sharePercent).toBe(40);
  });

  it('normalizes merchant names deterministically for Redis lookup keys', () => {
    expect(normalizeMerchantKey('  Swiggy! Instamart  #22 ')).toBe('swiggy instamart 22');
  });
});

describe('AI PII stripping & receipt storage validation', () => {
  it('strips emails, UPI IDs, PAN, and long phone/card numbers while keeping expense amounts', () => {
    const sanitized = stripPiiForAi(
      'Paid Swiggy 450 via rahul@okaxis card 4111-1111-1111-1234 email rahul@example.com PAN ABCDE1234F',
    );
    expect(sanitized).toContain('Swiggy 450');
    expect(sanitized).not.toContain('rahul@okaxis');
    expect(sanitized).not.toContain('rahul@example.com');
    expect(sanitized).not.toContain('4111-1111-1111-1234');
    expect(sanitized).not.toContain('ABCDE1234F');
  });

  it('validates JPEG/PNG/WebP magic bytes and rejects spoofed MIME types or >10MB payloads', () => {
    const validPng = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48,
    ]);
    expect(detectImageMimeFromBytes(validPng)).toBe('image/png');
    const validated = validateReceiptBytes({
      userId: 'u1',
      fileName: '../receipt.png',
      mimeType: 'image/png',
      bytes: validPng,
    });
    expect(validated.verifiedMime).toBe('image/png');
    expect(validated.safeName).not.toContain('/');

    // Spoofed SVG labeled as PNG must fail magic-byte verification
    const fakeSvg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect(() =>
      validateReceiptBytes({
        userId: 'u1',
        fileName: 'evil.png',
        mimeType: 'image/png',
        bytes: fakeSvg,
      }),
    ).toThrow();

    // Oversized > 10 MB must fail
    const oversized = new Uint8Array(10 * 1024 * 1024 + 1024);
    oversized.set(validPng, 0);
    expect(() =>
      validateReceiptBytes({
        userId: 'u1',
        fileName: 'large.png',
        mimeType: 'image/png',
        bytes: oversized,
      }),
    ).toThrow();
  });
});

describe('Expenses & Budgets Zod schemas', () => {
  it('validates createExpenseSchema, createBudgetSchema, bulkExpensesSchema & smartParseExpenseSchema', () => {
    const validExpense = createExpenseSchema.safeParse({
      accountId: '66b9e1014f1b2c001e3a0101',
      categoryId: '66b9e2014f1b2c001e3a0201',
      amount: 45000,
      currency: 'INR',
      date: new Date().toISOString(),
      merchant: 'Swiggy',
      paymentMethod: 'upi',
    });
    expect(validExpense.success).toBe(true);

    const zeroExpense = createExpenseSchema.safeParse({
      accountId: '66b9e1014f1b2c001e3a0101',
      categoryId: '66b9e2014f1b2c001e3a0201',
      amount: 0,
      currency: 'INR',
      date: new Date().toISOString(),
      merchant: 'Swiggy',
      paymentMethod: 'upi',
    });
    expect(zeroExpense.success).toBe(false);

    const validBudget = createBudgetSchema.safeParse({
      categoryId: null,
      period: 'monthly',
      amount: 5_000_000,
      alertThreshold: 80,
    });
    expect(validBudget.success).toBe(true);

    const validBulk = bulkExpensesSchema.safeParse({
      action: 'changeCategory',
      ids: ['66b9f11a4f1b2c001e3a1001'],
      categoryId: '66b9e2014f1b2c001e3a0201',
    });
    expect(validBulk.success).toBe(true);

    const validSmart = smartParseExpenseSchema.safeParse({
      text: 'Swiggy 450 yesterday',
      currency: 'INR',
    });
    expect(validSmart.success).toBe(true);
  });
});
