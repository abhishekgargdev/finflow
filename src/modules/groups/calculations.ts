import type { GroupSplitType } from '@/constants/groups';
import type { GroupActivityDiffDTO } from '@/modules/groups/schema';

export interface SplitComputedEntry {
  memberId: string;
  amount: number;
  percentage?: number;
  shares?: number;
}

/**
 * Resolves which participant receives any rounding remainder paise.
 * Prefers the primary payer (per Splitwise / FinFlow convention), falling back to the first participant.
 */
function resolveRemainderRecipientIndex(
  memberIds: readonly string[],
  primaryPayerId?: string | null,
): number {
  if (primaryPayerId) {
    const payerIdx = memberIds.indexOf(primaryPayerId);
    if (payerIdx !== -1) return payerIdx;
  }
  return 0;
}

/**
 * Equal split across participants in integer minor units.
 * Remainder paise (totalMinor % count) are assigned deterministically to the primary payer if participating.
 */
export function computeEqualSplits(
  totalMinor: number,
  memberIds: readonly string[],
  primaryPayerId?: string | null,
): SplitComputedEntry[] {
  const total = Math.max(0, Math.trunc(totalMinor));
  const uniqueIds = [...new Set(memberIds.filter(Boolean))];
  if (uniqueIds.length === 0) return [];

  const base = Math.floor(total / uniqueIds.length);
  const remainder = total - base * uniqueIds.length;
  const recipientIdx = resolveRemainderRecipientIndex(uniqueIds, primaryPayerId);

  return uniqueIds.map((memberId, index) => ({
    memberId,
    amount: base + (index === recipientIdx ? remainder : 0),
  }));
}

/**
 * Exact split validation & normalization in integer minor units.
 */
export function computeExactSplits(
  totalMinor: number,
  entries: ReadonlyArray<{ memberId: string; amount: number }>,
): { splits: SplitComputedEntry[]; remainingMinor: number; isValid: boolean } {
  const total = Math.max(0, Math.trunc(totalMinor));
  const splits = entries.map((entry) => ({
    memberId: entry.memberId,
    amount: Math.max(0, Math.trunc(entry.amount)),
  }));
  const allocated = splits.reduce((sum, item) => sum + item.amount, 0);
  const remainingMinor = total - allocated;
  return {
    splits,
    remainingMinor,
    isValid: splits.length > 0 && remainingMinor === 0,
  };
}

/**
 * Percentage split in integer minor units.
 * Floors each participant's share and assigns any rounding remainder paise to the primary payer
 * (or first participant) so splits always sum to totalMinor exactly.
 */
export function computePercentageSplits(
  totalMinor: number,
  entries: ReadonlyArray<{ memberId: string; percentage: number }>,
  primaryPayerId?: string | null,
): { splits: SplitComputedEntry[]; totalPercentage: number; isValid: boolean } {
  const total = Math.max(0, Math.trunc(totalMinor));
  const validEntries = entries.filter((e) => e.memberId);
  if (validEntries.length === 0) {
    return { splits: [], totalPercentage: 0, isValid: false };
  }

  const totalPercentage =
    Math.round(validEntries.reduce((sum, e) => sum + Math.max(0, e.percentage), 0) * 100) / 100;
  const isValid = Math.abs(totalPercentage - 100) <= 0.05;

  const floored = validEntries.map((entry) => {
    const pct = Math.max(0, entry.percentage);
    return {
      memberId: entry.memberId,
      percentage: Math.round(pct * 100) / 100,
      amount: Math.floor((total * pct) / 100),
    };
  });

  const allocated = floored.reduce((sum, item) => sum + item.amount, 0);
  const remainder = total - allocated;

  if (isValid && remainder !== 0) {
    const recipientIdx = resolveRemainderRecipientIndex(
      floored.map((f) => f.memberId),
      primaryPayerId,
    );
    floored[recipientIdx] = {
      ...floored[recipientIdx],
      amount: Math.max(0, floored[recipientIdx].amount + remainder),
    };
  }

  return { splits: floored, totalPercentage, isValid };
}

/**
 * Shares split in integer minor units.
 * Computes floor((totalMinor * shares) / totalShares) and assigns remainder paise to the primary payer.
 */
export function computeShareSplits(
  totalMinor: number,
  entries: ReadonlyArray<{ memberId: string; shares: number }>,
  primaryPayerId?: string | null,
): { splits: SplitComputedEntry[]; totalShares: number; isValid: boolean } {
  const total = Math.max(0, Math.trunc(totalMinor));
  const validEntries = entries.filter((e) => e.memberId);
  const totalShares = validEntries.reduce((sum, e) => sum + Math.max(0, e.shares), 0);

  if (validEntries.length === 0 || totalShares <= 0) {
    return {
      splits: validEntries.map((e) => ({ memberId: e.memberId, shares: Math.max(0, e.shares), amount: 0 })),
      totalShares,
      isValid: false,
    };
  }

  const floored = validEntries.map((entry) => {
    const shares = Math.max(0, entry.shares);
    return {
      memberId: entry.memberId,
      shares,
      amount: Math.floor((total * shares) / totalShares),
    };
  });

  const allocated = floored.reduce((sum, item) => sum + item.amount, 0);
  const remainder = total - allocated;
  if (remainder !== 0) {
    const positiveIds = floored.map((f) => f.memberId);
    const recipientIdx = resolveRemainderRecipientIndex(positiveIds, primaryPayerId);
    floored[recipientIdx] = {
      ...floored[recipientIdx],
      amount: Math.max(0, floored[recipientIdx].amount + remainder),
    };
  }

  return { splits: floored, totalShares, isValid: true };
}

/**
 * Unified split calculator used by both the interactive split editor and server validation.
 */
export function computeGroupSplits(params: {
  splitType: GroupSplitType;
  totalMinor: number;
  primaryPayerId?: string | null;
  participants: ReadonlyArray<{
    memberId: string;
    amount?: number;
    percentage?: number;
    shares?: number;
  }>;
}): {
  splits: SplitComputedEntry[];
  remainingMinor: number;
  totalPercentage?: number;
  totalShares?: number;
  isValid: boolean;
} {
  const total = Math.max(0, Math.trunc(params.totalMinor));

  if (params.splitType === 'equal') {
    const splits = computeEqualSplits(
      total,
      params.participants.map((p) => p.memberId),
      params.primaryPayerId,
    );
    const allocated = splits.reduce((sum, s) => sum + s.amount, 0);
    return {
      splits,
      remainingMinor: total - allocated,
      isValid: splits.length > 0 && allocated === total,
    };
  }

  if (params.splitType === 'exact') {
    return computeExactSplits(
      total,
      params.participants.map((p) => ({
        memberId: p.memberId,
        amount: p.amount ?? 0,
      })),
    );
  }

  if (params.splitType === 'percentage') {
    const res = computePercentageSplits(
      total,
      params.participants.map((p) => ({
        memberId: p.memberId,
        percentage: p.percentage ?? 0,
      })),
      params.primaryPayerId,
    );
    const allocated = res.splits.reduce((sum, s) => sum + s.amount, 0);
    return {
      splits: res.splits,
      remainingMinor: total - allocated,
      totalPercentage: res.totalPercentage,
      isValid: res.isValid && allocated === total,
    };
  }

  const res = computeShareSplits(
    total,
    params.participants.map((p) => ({
      memberId: p.memberId,
      shares: p.shares ?? 0,
    })),
    params.primaryPayerId,
  );
  const allocated = res.splits.reduce((sum, s) => sum + s.amount, 0);
  return {
    splits: res.splits,
    remainingMinor: total - allocated,
    totalShares: res.totalShares,
    isValid: res.isValid && allocated === total,
  };
}

export interface BalanceMemberInput {
  memberId: string;
  name: string;
  email: string | null;
}

export interface BalanceExpenseInput {
  paidBy: ReadonlyArray<{ memberId: string; amount: number }>;
  splits: ReadonlyArray<{ memberId: string; amount: number }>;
}

export interface BalanceSettlementInput {
  from: string;
  to: string;
  amount: number;
}

export interface ComputedMemberBalance {
  memberId: string;
  paidMinor: number;
  owedMinor: number;
  settledOutMinor: number;
  settledInMinor: number;
  /** Positive = member is owed money; Negative = member owes money. */
  netBalanceMinor: number;
}

/**
 * Computes exact per-member integer minor-unit net balances across all group expenses and settlements.
 * Invariant: sum(netBalanceMinor) === 0 across all members.
 */
export function computeMemberBalances(
  memberIds: readonly string[],
  expenses: readonly BalanceExpenseInput[],
  settlements: readonly BalanceSettlementInput[],
): ComputedMemberBalance[] {
  const map = new Map<string, ComputedMemberBalance>();

  const ensure = (memberId: string): ComputedMemberBalance => {
    let row = map.get(memberId);
    if (!row) {
      row = {
        memberId,
        paidMinor: 0,
        owedMinor: 0,
        settledOutMinor: 0,
        settledInMinor: 0,
        netBalanceMinor: 0,
      };
      map.set(memberId, row);
    }
    return row;
  };

  for (const id of memberIds) {
    ensure(id);
  }

  for (const expense of expenses) {
    for (const payer of expense.paidBy) {
      ensure(payer.memberId).paidMinor += Math.max(0, Math.trunc(payer.amount));
    }
    for (const split of expense.splits) {
      ensure(split.memberId).owedMinor += Math.max(0, Math.trunc(split.amount));
    }
  }

  for (const settlement of settlements) {
    const amt = Math.max(0, Math.trunc(settlement.amount));
    if (amt <= 0 || settlement.from === settlement.to) continue;
    // Debtor pays money out (+netBalance toward 0); creditor receives money (-netBalance toward 0)
    ensure(settlement.from).settledOutMinor += amt;
    ensure(settlement.to).settledInMinor += amt;
  }

  const results: ComputedMemberBalance[] = [];
  for (const row of map.values()) {
    row.netBalanceMinor =
      row.paidMinor - row.owedMinor + row.settledOutMinor - row.settledInMinor;
    results.push(row);
  }

  return results;
}

export interface SimplifiedTransfer {
  fromMemberId: string;
  toMemberId: string;
  amountMinor: number;
}

/**
 * Minimizes the number of settlement transfers needed to clear all group debts:
 * 1. Exact-match pass: pairs any debtor and creditor with identical magnitudes in a single transfer.
 * 2. Greedy min-cash-flow pass: repeatedly settles the largest debtor against the largest creditor.
 * Guarantees conservation of minor units and at most (N - 1) transfers for N non-zero participants.
 */
export function simplifyDebts(
  balances: ReadonlyArray<{ memberId: string; netBalanceMinor: number }>,
): SimplifiedTransfer[] {
  const creditors: Array<{ memberId: string; amount: number }> = [];
  const debtors: Array<{ memberId: string; amount: number }> = [];

  for (const row of balances) {
    const net = Math.trunc(row.netBalanceMinor);
    if (net > 0) {
      creditors.push({ memberId: row.memberId, amount: net });
    } else if (net < 0) {
      debtors.push({ memberId: row.memberId, amount: -net });
    }
  }

  const transfers: SimplifiedTransfer[] = [];

  // Pass 1: exact-value matching removes 2 nodes per transfer (strictly optimal when exact pairs exist)
  creditors.sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId));
  debtors.sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId));

  for (const debtor of debtors) {
    if (debtor.amount <= 0) continue;
    const exactCreditor = creditors.find((c) => c.amount === debtor.amount && c.amount > 0);
    if (exactCreditor) {
      transfers.push({
        fromMemberId: debtor.memberId,
        toMemberId: exactCreditor.memberId,
        amountMinor: debtor.amount,
      });
      debtor.amount = 0;
      exactCreditor.amount = 0;
    }
  }

  // Pass 2: greedy max-debtor -> max-creditor matching
  const activeCreditors = creditors.filter((c) => c.amount > 0);
  const activeDebtors = debtors.filter((d) => d.amount > 0);

  while (activeCreditors.length > 0 && activeDebtors.length > 0) {
    activeCreditors.sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId));
    activeDebtors.sort((a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId));

    const creditor = activeCreditors[0];
    const debtor = activeDebtors[0];
    const transferAmount = Math.min(creditor.amount, debtor.amount);

    if (transferAmount <= 0) break;

    transfers.push({
      fromMemberId: debtor.memberId,
      toMemberId: creditor.memberId,
      amountMinor: transferAmount,
    });

    creditor.amount -= transferAmount;
    debtor.amount -= transferAmount;

    if (creditor.amount === 0) activeCreditors.shift();
    if (debtor.amount === 0) activeDebtors.shift();
  }

  return transfers;
}

/**
 * Generates structured audit trail diffs between an existing and updated group expense.
 */
export function buildExpenseAuditDiff(
  before: {
    title: string;
    amount: number;
    splitType: GroupSplitType;
    category: string;
    date: string;
    notes: string;
  },
  after: {
    title: string;
    amount: number;
    splitType: GroupSplitType;
    category: string;
    date: string;
    notes: string;
  },
): GroupActivityDiffDTO[] {
  const diffs: GroupActivityDiffDTO[] = [];
  if (before.title !== after.title) {
    diffs.push({ field: 'title', before: before.title, after: after.title });
  }
  if (before.amount !== after.amount) {
    diffs.push({ field: 'amount', before: String(before.amount), after: String(after.amount) });
  }
  if (before.splitType !== after.splitType) {
    diffs.push({ field: 'splitType', before: before.splitType, after: after.splitType });
  }
  if (before.category !== after.category) {
    diffs.push({ field: 'category', before: before.category, after: after.category });
  }
  if (before.date.slice(0, 10) !== after.date.slice(0, 10)) {
    diffs.push({ field: 'date', before: before.date.slice(0, 10), after: after.date.slice(0, 10) });
  }
  if (before.notes !== after.notes) {
    diffs.push({ field: 'notes', before: before.notes || '—', after: after.notes || '—' });
  }
  return diffs;
}
