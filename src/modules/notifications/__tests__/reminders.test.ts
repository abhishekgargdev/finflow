import { describe, expect, it } from 'vitest';
import {
  evaluateBudgetCrossReminders,
  evaluateGoogleSheetsMonthlyReminder,
  evaluateLowBalanceReminders,
} from '../reminders';

describe('Low Account Balance reminders', () => {
  it('flags non-credit-card active accounts below minimumBalance with accurate shortfall and severity', () => {
    const reminders = evaluateLowBalanceReminders([
      {
        id: 'a1',
        name: 'HDFC Savings',
        type: 'savings',
        currency: 'INR',
        currentBalance: 750_000, // ₹7,500
        minimumBalance: 1_000_000, // ₹10,000
      },
      {
        id: 'a2',
        name: 'Yes Daily',
        type: 'bank',
        currency: 'INR',
        currentBalance: 200_000, // ₹2,000 (< 50% of ₹10,000)
        minimumBalance: 1_000_000,
      },
      {
        id: 'a3',
        name: 'Healthy Bank',
        type: 'bank',
        currency: 'INR',
        currentBalance: 1_500_000,
        minimumBalance: 1_000_000,
      },
      {
        id: 'a4',
        name: 'ICICI Credit Card',
        type: 'credit_card',
        currency: 'INR',
        currentBalance: -500_000,
        minimumBalance: 100_000,
      },
      {
        id: 'a5',
        name: 'Archived Bank',
        type: 'bank',
        currency: 'INR',
        currentBalance: 0,
        minimumBalance: 500_000,
        isArchived: true,
      },
    ]);

    expect(reminders).toHaveLength(2);
    expect(reminders[0].accountId).toBe('a1');
    expect(reminders[0].shortfallMinor).toBe(250_000);
    expect(reminders[0].severity).toBe('warning');
    expect(reminders[1].accountId).toBe('a2');
    expect(reminders[1].shortfallMinor).toBe(800_000);
    expect(reminders[1].severity).toBe('critical');
  });
});

describe('Budget Crossed / Threshold reminders', () => {
  it('flags exceeded and threshold-approaching budgets while ignoring healthy ones', () => {
    const alerts = evaluateBudgetCrossReminders({
      currency: 'INR',
      budgets: [
        {
          id: 'b1',
          label: 'Food & Dining',
          limitMinor: 1_000_000,
          alertThreshold: 80,
          spentMinor: 1_250_000,
        },
        {
          id: 'b2',
          label: 'Transport',
          limitMinor: 500_000,
          alertThreshold: 80,
          spentMinor: 420_000,
        },
        {
          id: 'b3',
          label: 'Utilities',
          limitMinor: 400_000,
          alertThreshold: 80,
          spentMinor: 200_000,
        },
      ],
    });

    expect(alerts).toHaveLength(2);
    expect(alerts[0].budgetId).toBe('b1');
    expect(alerts[0].status).toBe('exceeded');
    expect(alerts[0].overBudgetMinor).toBe(250_000);
    expect(alerts[0].percentUsed).toBe(125);
    expect(alerts[1].budgetId).toBe('b2');
    expect(alerts[1].status).toBe('warning');
    expect(alerts[1].percentUsed).toBe(84);
  });
});

describe('Google Sheets Monthly Sync Left reminders', () => {
  it('reports remaining syncs, days left in month, and escalates severity near month end', () => {
    const reminder = evaluateGoogleSheetsMonthlyReminder({
      connected: true,
      monthlySyncTarget: 3,
      monthlySyncCount: 1,
      monthlySyncMonthKey: '2026-12',
      now: new Date('2026-12-28T10:00:00.000Z'),
    });

    expect(reminder.monthKey).toBe('2026-12');
    expect(reminder.monthlySyncRemaining).toBe(2);
    expect(reminder.daysLeftInMonth).toBe(3);
    expect(reminder.needsReminder).toBe(true);
    expect(reminder.severity).toBe('warning');
    expect(reminder.message).toContain('2 of 3 monthly Google Sheet syncs left');
  });

  it('resets count cleanly on a new month and marks complete once target is reached', () => {
    const rolledOver = evaluateGoogleSheetsMonthlyReminder({
      connected: true,
      monthlySyncTarget: 2,
      monthlySyncCount: 2,
      monthlySyncMonthKey: '2026-11',
      now: new Date('2026-12-10T10:00:00.000Z'),
    });
    expect(rolledOver.monthlySyncCount).toBe(0);
    expect(rolledOver.monthlySyncRemaining).toBe(2);
    expect(rolledOver.needsReminder).toBe(true);
    expect(rolledOver.severity).toBe('info');

    const completed = evaluateGoogleSheetsMonthlyReminder({
      connected: true,
      monthlySyncTarget: 2,
      monthlySyncCount: 2,
      monthlySyncMonthKey: '2026-12',
      now: new Date('2026-12-20T10:00:00.000Z'),
    });
    expect(completed.monthlySyncRemaining).toBe(0);
    expect(completed.needsReminder).toBe(false);
  });
});
