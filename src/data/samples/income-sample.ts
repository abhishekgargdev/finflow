import type { IncomeDTO, IncomeSummaryResponse } from '@/modules/income/schema';

/**
 * Sample integer minor-unit fixtures for Income module tests and previews.
 */
export const SAMPLE_INCOMES: readonly IncomeDTO[] = [
  {
    id: '65f1b0000000000000000201',
    userId: '65f1a0000000000000000001',
    accountId: '65f1a0000000000000000101',
    categoryId: '65f1c0000000000000000301',
    amount: 14_500_000,
    currency: 'INR',
    date: '2026-04-01T04:30:00.000Z',
    title: 'Monthly Salary — Acme Systems',
    notes: 'Net credit after TDS and PF deduction',
    tags: ['salary', 'primary'],
    attachments: [
      {
        name: 'April 2026 Payslip.pdf',
        url: 'https://docs.example.com/payslips/2026-04.pdf',
        mimeType: 'application/pdf',
      },
    ],
    isRecurring: true,
    recurrenceRule: {
      frequency: 'monthly',
      interval: 1,
      startDate: '2026-01-01T04:30:00.000Z',
      endDate: null,
      nextRunAt: '2026-05-01T04:30:00.000Z',
    },
    recurrenceParentId: null,
    status: 'received',
    createdAt: '2026-04-01T04:31:00.000Z',
    updatedAt: '2026-04-01T04:31:00.000Z',
  },
  {
    id: '65f1b0000000000000000202',
    userId: '65f1a0000000000000000001',
    accountId: '65f1a0000000000000000101',
    categoryId: '65f1c0000000000000000302',
    amount: 3_500_000,
    currency: 'INR',
    date: '2026-04-08T10:00:00.000Z',
    title: 'Design System Advisory Retainer',
    notes: 'Invoice #INV-2026-014 settled via NEFT',
    tags: ['freelance', 'retainer'],
    attachments: [],
    isRecurring: false,
    recurrenceRule: null,
    recurrenceParentId: null,
    status: 'received',
    createdAt: '2026-04-08T10:05:00.000Z',
    updatedAt: '2026-04-08T10:05:00.000Z',
  },
];

export const SAMPLE_INCOME_SUMMARY: IncomeSummaryResponse = {
  monthKey: '2026-04',
  currency: 'INR',
  thisMonthMinor: 18_000_000,
  lastMonthMinor: 15_200_000,
  changePercent: 18.4,
  thisMonthCount: 2,
  recurringActiveCount: 1,
  topSource: {
    title: 'Monthly Salary — Acme Systems',
    totalMinor: 14_500_000,
    count: 1,
  },
  sparkline: [
    { monthKey: '2025-11', label: 'Nov', totalMinor: 14_500_000, count: 1 },
    { monthKey: '2025-12', label: 'Dec', totalMinor: 16_000_000, count: 2 },
    { monthKey: '2026-01', label: 'Jan', totalMinor: 14_500_000, count: 1 },
    { monthKey: '2026-02', label: 'Feb', totalMinor: 15_800_000, count: 2 },
    { monthKey: '2026-03', label: 'Mar', totalMinor: 15_200_000, count: 2 },
    { monthKey: '2026-04', label: 'Apr', totalMinor: 18_000_000, count: 2 },
  ],
};
