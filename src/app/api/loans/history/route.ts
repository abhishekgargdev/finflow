import { apiSuccess } from '@/lib/api-response';
import { connectToDatabase } from '@/lib/mongoose';
import { withApi } from '@/lib/with-api';
import {
  computeMonthlyLoanPendingTrend,
  computeTopCounterparties,
} from '@/modules/loans/calculations';
import { LoanModel, LoanPaymentModel } from '@/modules/loans/model';

export const runtime = 'nodejs';

/**
 * GET /api/loans/history
 * Returns flattened chronological repayment history across all loans,
 * 12-month pending trend data (Lent vs Borrowed), and top open counterparties.
 */
export const GET = withApi(
  async (_req, ctx) => {
    await connectToDatabase();
    const userId = ctx.user!.id;

    const [loans, payments] = await Promise.all([
      LoanModel.find({ userId, deletedAt: null }).lean().exec(),
      LoanPaymentModel.find({ userId, deletedAt: null }).sort({ date: -1 }).lean().exec(),
    ]);

    const loanById = new Map(loans.map((l) => [String(l._id), l]));

    const repayments = payments.map((p) => {
      const parent = loanById.get(String(p.loanId));
      return {
        id: String(p._id),
        loanId: String(p.loanId),
        counterpartyName: parent?.counterparty.name ?? 'Unknown',
        direction: parent?.direction ?? 'lent',
        amountMinor: Math.trunc(p.amount),
        currency: parent?.currency ?? ctx.user!.currency,
        type: p.type,
        date: new Date(p.date).toISOString(),
        notes: p.notes ?? '',
      };
    });

    const monthlyTrend = computeMonthlyLoanPendingTrend(
      loans.map((l) => ({
        id: String(l._id),
        direction: l.direction,
        principalMinor: l.principal,
        startDate: new Date(l.startDate),
      })),
      payments.map((p) => ({
        loanId: String(p.loanId),
        amountMinor: p.amount,
        date: new Date(p.date),
      })),
      12,
    );

    const paidByLoan = new Map<string, number>();
    for (const p of payments) {
      const key = String(p.loanId);
      paidByLoan.set(key, (paidByLoan.get(key) ?? 0) + Math.trunc(p.amount));
    }

    const loanSnapshots = loans.map((l) => {
      const paid = paidByLoan.get(String(l._id)) ?? 0;
      return {
        direction: l.direction,
        counterpartyName: l.counterparty.name,
        principalMinor: Math.trunc(l.principal),
        paidMinor: paid,
        outstandingMinor: Math.max(0, Math.trunc(l.principal) - paid),
      };
    });

    const lentTotal = loanSnapshots
      .filter((l) => l.direction === 'lent')
      .reduce((s, l) => s + l.principalMinor, 0);
    const lentReturned = loanSnapshots
      .filter((l) => l.direction === 'lent')
      .reduce((s, l) => s + Math.min(l.principalMinor, l.paidMinor), 0);
    const lentPending = Math.max(0, lentTotal - lentReturned);

    const borrowedTotal = loanSnapshots
      .filter((l) => l.direction === 'borrowed')
      .reduce((s, l) => s + l.principalMinor, 0);
    const borrowedReturned = loanSnapshots
      .filter((l) => l.direction === 'borrowed')
      .reduce((s, l) => s + Math.min(l.principalMinor, l.paidMinor), 0);
    const borrowedPending = Math.max(0, borrowedTotal - borrowedReturned);

    return apiSuccess(
      {
        repayments,
        monthlyTrend,
        comparison: [
          {
            group: 'Money I Lent',
            totalMinor: lentTotal,
            returnedMinor: lentReturned,
            pendingMinor: lentPending,
          },
          {
            group: 'Money I Borrowed',
            totalMinor: borrowedTotal,
            returnedMinor: borrowedReturned,
            pendingMinor: borrowedPending,
          },
        ],
        topBorrowers: computeTopCounterparties(loanSnapshots, 'lent', 6),
        topLenders: computeTopCounterparties(loanSnapshots, 'borrowed', 6),
      },
      {
        requestId: ctx.requestId,
        durationMs: Date.now() - ctx.startedAt,
      },
    );
  },
  {
    requireAuth: true,
    rateLimit: 'API_NORMAL',
  },
);
