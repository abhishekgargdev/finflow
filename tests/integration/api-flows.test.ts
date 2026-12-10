import { describe, expect, it } from 'bun:test';
import {
  generateSecureTokenPair,
  hashPassword,
  hashToken,
  verifyPassword,
} from '@/modules/auth/password';
import { loginSchema, signupSchema } from '@/modules/auth/schema';
import { createExpenseSchema } from '@/modules/expenses/schema';
import { createIncomeSchema } from '@/modules/income/schema';
import { neutralizeFormulaCell } from '@/modules/privacy/calculations';

describe('Integration: Auth Security & Credential Flows', () => {
  it('enforces strong password rules and accepts valid signup payloads', () => {
    const weak = signupSchema.safeParse({
      name: 'Aarav',
      email: 'aarav@example.com',
      password: 'password',
      confirmPassword: 'password',
    });
    expect(weak.success).toBe(false);

    const strong = signupSchema.safeParse({
      name: 'Aarav Sharma',
      email: 'AARAV@Example.com',
      password: 'FinFlow#2026Strong',
      confirmPassword: 'FinFlow#2026Strong',
      currency: 'INR',
    });
    expect(strong.success).toBe(true);
    if (strong.success) {
      expect(strong.data.email).toBe('aarav@example.com');
    }
  });

  it('hashes passwords with bcrypt and produces non-reversible SHA-256 token pairs', async () => {
    const hashed = await hashPassword('FinFlow#2026Strong');
    expect(hashed).not.toBe('FinFlow#2026Strong');
    expect(await verifyPassword('FinFlow#2026Strong', hashed)).toBe(true);
    expect(await verifyPassword('WrongPassword!1', hashed)).toBe(false);

    const pair = generateSecureTokenPair(32);
    expect(pair.rawToken).not.toBe(pair.tokenHash);
    expect(hashToken(pair.rawToken)).toBe(pair.tokenHash);
  });

  it('normalizes login credentials cleanly', () => {
    const parsed = loginSchema.safeParse({
      email: '  USER@FINFLOW.APP  ',
      password: 'secret',
      rememberMe: true,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe('user@finflow.app');
    }
  });
});

describe('Integration: Transaction Schema & Import Safety', () => {
  it('enforces integer minor units for expense and income mutations', () => {
    const sampleId = '65f0a1b2c3d4e5f6a7b8c9d0';
    const validExpense = createExpenseSchema.safeParse({
      accountId: sampleId,
      categoryId: sampleId,
      merchant: 'Weekly Groceries',
      amount: 145000,
      date: '2026-04-01T00:00:00.000Z',
      paymentMethod: 'upi',
    });
    expect(validExpense.success).toBe(true);

    const floatingExpense = createExpenseSchema.safeParse({
      accountId: sampleId,
      categoryId: sampleId,
      merchant: 'Invalid float',
      amount: 145.5,
      date: '2026-04-01T00:00:00.000Z',
    });
    expect(floatingExpense.success).toBe(false);

    const validIncome = createIncomeSchema.safeParse({
      accountId: sampleId,
      categoryId: sampleId,
      title: 'Monthly Salary',
      amount: 12500000,
      date: '2026-04-01T00:00:00.000Z',
    });
    expect(validIncome.success).toBe(true);
  });

  it('sanitizes untrusted spreadsheet import cells against formula execution', () => {
    const importedRows = [
      { merchant: '=HYPERLINK("https://evil.test","Click")', amountMinor: 50000 },
      { merchant: 'Coffee Roasters', amountMinor: 32500 },
    ];
    const safeRows = importedRows.map((row) => ({
      ...row,
      merchant: neutralizeFormulaCell(row.merchant),
    }));

    expect(safeRows[0]?.merchant.startsWith("'=")).toBe(true);
    expect(safeRows[1]?.merchant).toBe('Coffee Roasters');
  });
});
