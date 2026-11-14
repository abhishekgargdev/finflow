import { ROUTES } from '@/constants/routes';
import { SEARCH_GROUP_META, type SearchGroupKey } from '@/constants/search';
import { connectToDatabase, escapeRegex } from '@/lib/mongoose';
import { AccountModel, TransferModel } from '@/modules/accounts/model';
import { CategoryModel, TagModel } from '@/modules/categories/model';
import { DocumentModel } from '@/modules/documents/model';
import { ExpenseModel } from '@/modules/expenses/model';
import { GroupModel } from '@/modules/groups/model';
import { IncomeModel } from '@/modules/income/model';
import { HoldingModel } from '@/modules/investments/model';
import { LoanModel } from '@/modules/loans/model';
import {
  parseRequestedSearchGroups,
  scoreSearchMatch,
  searchAppPages,
} from './calculations';
import type {
  GlobalSearchQuery,
  GlobalSearchResponseDTO,
  SearchResultGroupDTO,
  SearchResultItemDTO,
} from './schema';

function rankAndTrim(
  query: string,
  items: SearchResultItemDTO[],
  limit: number,
): SearchResultItemDTO[] {
  return [...items]
    .sort((a, b) => {
      const scoreDiff =
        scoreSearchMatch(query, b.title, b.subtitle) -
        scoreSearchMatch(query, a.title, a.subtitle);
      if (scoreDiff !== 0) return scoreDiff;
      const dateA = a.dateIso ? new Date(a.dateIso).getTime() : 0;
      const dateB = b.dateIso ? new Date(b.dateIso).getTime() : 0;
      return dateB - dateA;
    })
    .slice(0, limit);
}

class SearchService {
  /**
   * Executes user-scoped parallel search across transactions, accounts, categories,
   * loans, holdings, groups, documents, and workspace pages.
   */
  async globalSearch(userId: string, query: GlobalSearchQuery): Promise<GlobalSearchResponseDTO> {
    const startedAt = Date.now();
    const rawQ = query.q.trim();
    const limit = query.limit;
    const requestedGroups = new Set<SearchGroupKey>(parseRequestedSearchGroups(query.types));

    await connectToDatabase();

    const regex = new RegExp(escapeRegex(rawQ), 'i');

    const groupTasks = new Map<SearchGroupKey, Promise<SearchResultItemDTO[]>>();

    if (requestedGroups.has('transactions')) {
      groupTasks.set(
        'transactions',
        (async () => {
          const [expenses, incomes, transfers] = await Promise.all([
            ExpenseModel.find({
              userId,
              deletedAt: null,
              $or: [{ merchant: regex }, { normalizedMerchant: regex }, { notes: regex }, { tags: regex }],
            })
              .sort({ date: -1 })
              .limit(limit)
              .select('_id merchant amount currency date paymentMethod notes')
              .lean()
              .exec(),
            IncomeModel.find({
              userId,
              deletedAt: null,
              $or: [{ title: regex }, { notes: regex }, { tags: regex }],
            })
              .sort({ date: -1 })
              .limit(limit)
              .select('_id title amount currency date status notes')
              .lean()
              .exec(),
            TransferModel.find({
              userId,
              deletedAt: null,
              note: regex,
            })
              .sort({ occurredAt: -1 })
              .limit(limit)
              .select('_id note amountMinor currency occurredAt')
              .lean()
              .exec(),
          ]);

          const combined: SearchResultItemDTO[] = [
            ...expenses.map((exp): SearchResultItemDTO => ({
              id: String(exp._id),
              group: 'transactions',
              subType: 'expense',
              title: exp.merchant,
              subtitle: exp.notes
                ? `Expense · ${exp.notes}`
                : `Expense · ${exp.paymentMethod.toUpperCase()}`,
              href: `${ROUTES.EXPENSES}?search=${encodeURIComponent(exp.merchant)}`,
              amountMinor: -Math.abs(exp.amount),
              currency: exp.currency,
              dateIso: exp.date instanceof Date ? exp.date.toISOString() : null,
            })),
            ...incomes.map((inc): SearchResultItemDTO => ({
              id: String(inc._id),
              group: 'transactions',
              subType: 'income',
              title: inc.title,
              subtitle: inc.notes ? `Income · ${inc.notes}` : `Income · ${inc.status}`,
              href: `${ROUTES.INCOME}?search=${encodeURIComponent(inc.title)}`,
              amountMinor: Math.abs(inc.amount),
              currency: inc.currency,
              dateIso: inc.date instanceof Date ? inc.date.toISOString() : null,
            })),
            ...transfers.map((tr): SearchResultItemDTO => ({
              id: String(tr._id),
              group: 'transactions',
              subType: 'transfer',
              title: tr.note || 'Account Transfer',
              subtitle: 'Internal transfer',
              href: ROUTES.ACCOUNTS,
              amountMinor: tr.amountMinor,
              currency: tr.currency,
              dateIso: tr.occurredAt instanceof Date ? tr.occurredAt.toISOString() : null,
            })),
          ];

          return rankAndTrim(rawQ, combined, limit);
        })(),
      );
    }

    if (requestedGroups.has('accounts')) {
      groupTasks.set(
        'accounts',
        (async () => {
          const docs = await AccountModel.find({
            userId,
            deletedAt: null,
            $or: [{ name: regex }, { bankName: regex }, { last4: regex }, { type: regex }],
          })
            .sort({ sortOrder: 1 })
            .limit(limit)
            .select('_id name bankName type last4 currentBalance currency')
            .lean()
            .exec();

          return docs.map((acc): SearchResultItemDTO => ({
            id: String(acc._id),
            group: 'accounts',
            subType: acc.type,
            title: acc.name,
            subtitle: [acc.bankName, acc.last4 ? `•••• ${acc.last4}` : null, acc.type.replace(/_/g, ' ')]
              .filter(Boolean)
              .join(' · '),
            href: ROUTES.ACCOUNTS,
            amountMinor: acc.currentBalance,
            currency: acc.currency,
            dateIso: null,
          }));
        })(),
      );
    }

    if (requestedGroups.has('categories')) {
      groupTasks.set(
        'categories',
        (async () => {
          const [categories, tags] = await Promise.all([
            CategoryModel.find({
              userId,
              deletedAt: null,
              $or: [{ name: regex }, { normalizedName: regex }],
            })
              .sort({ sortOrder: 1 })
              .limit(limit)
              .select('_id name type budget')
              .lean()
              .exec(),
            TagModel.find({
              userId,
              deletedAt: null,
              $or: [{ name: regex }, { normalizedName: regex }],
            })
              .sort({ name: 1 })
              .limit(limit)
              .select('_id name')
              .lean()
              .exec(),
          ]);

          const combined: SearchResultItemDTO[] = [
            ...categories.map((cat): SearchResultItemDTO => ({
              id: String(cat._id),
              group: 'categories',
              subType: cat.type,
              title: cat.name,
              subtitle: `${cat.type === 'income' ? 'Income' : 'Expense'} category`,
              href: ROUTES.CATEGORIES,
              amountMinor: cat.budget ?? null,
              currency: null,
              dateIso: null,
            })),
            ...tags.map((tag): SearchResultItemDTO => ({
              id: String(tag._id),
              group: 'categories',
              subType: 'tag',
              title: `#${tag.name}`,
              subtitle: 'Transaction tag',
              href: ROUTES.CATEGORIES,
              amountMinor: null,
              currency: null,
              dateIso: null,
            })),
          ];

          return rankAndTrim(rawQ, combined, limit);
        })(),
      );
    }

    if (requestedGroups.has('loans')) {
      groupTasks.set(
        'loans',
        (async () => {
          const docs = await LoanModel.find({
            userId,
            deletedAt: null,
            $or: [
              { 'counterparty.name': regex },
              { 'counterparty.normalizedName': regex },
              { notes: regex },
            ],
          })
            .sort({ updatedAt: -1 })
            .limit(limit)
            .select('_id direction counterparty principal currency status dueDate')
            .lean()
            .exec();

          return docs.map((loan): SearchResultItemDTO => ({
            id: String(loan._id),
            group: 'loans',
            subType: loan.direction,
            title: loan.counterparty.name,
            subtitle: `${loan.direction === 'borrowed' ? 'Borrowed' : 'Lent'} · ${loan.status}`,
            href: ROUTES.LOANS,
            amountMinor: loan.principal,
            currency: loan.currency,
            dateIso: loan.dueDate instanceof Date ? loan.dueDate.toISOString() : null,
          }));
        })(),
      );
    }

    if (requestedGroups.has('holdings')) {
      groupTasks.set(
        'holdings',
        (async () => {
          const docs = await HoldingModel.find({
            userId,
            deletedAt: null,
            $or: [{ symbol: regex }, { name: regex }, { exchange: regex }, { notes: regex }],
          })
            .sort({ updatedAt: -1 })
            .limit(limit)
            .select('_id symbol name exchange assetType quantity avgBuyPrice currency')
            .lean()
            .exec();

          return docs.map((h): SearchResultItemDTO => ({
            id: String(h._id),
            group: 'holdings',
            subType: h.assetType,
            title: h.name,
            subtitle: [h.symbol, h.exchange, `${h.quantity} units`].filter(Boolean).join(' · '),
            href: ROUTES.INVESTMENTS,
            amountMinor: Math.round(h.quantity * h.avgBuyPrice),
            currency: h.currency,
            dateIso: null,
          }));
        })(),
      );
    }

    if (requestedGroups.has('groups')) {
      groupTasks.set(
        'groups',
        (async () => {
          const docs = await GroupModel.find({
            deletedAt: null,
            $and: [
              { $or: [{ createdBy: userId }, { 'members.userId': userId }] },
              { $or: [{ name: regex }, { 'members.name': regex }] },
            ],
          })
            .sort({ updatedAt: -1 })
            .limit(limit)
            .select('_id name members currency updatedAt')
            .lean()
            .exec();

          return docs.map((grp): SearchResultItemDTO => ({
            id: String(grp._id),
            group: 'groups',
            subType: 'group',
            title: grp.name,
            subtitle: `${grp.members.length} ${grp.members.length === 1 ? 'member' : 'members'}`,
            href: `${ROUTES.GROUPS}/${String(grp._id)}`,
            amountMinor: null,
            currency: grp.currency,
            dateIso: grp.updatedAt instanceof Date ? grp.updatedAt.toISOString() : null,
          }));
        })(),
      );
    }

    if (requestedGroups.has('documents')) {
      groupTasks.set(
        'documents',
        (async () => {
          const docs = await DocumentModel.find({
            userId,
            deletedAt: null,
            $or: [{ title: regex }, { notes: regex }, { tags: regex }, { 'file.name': regex }],
          })
            .sort({ createdAt: -1 })
            .limit(limit)
            .select('_id title type file.name expiryDate createdAt')
            .lean()
            .exec();

          return docs.map((doc): SearchResultItemDTO => ({
            id: String(doc._id),
            group: 'documents',
            subType: doc.type,
            title: doc.title,
            subtitle: [doc.type.replace(/_/g, ' '), doc.file?.name].filter(Boolean).join(' · '),
            href: ROUTES.DOCUMENTS,
            amountMinor: null,
            currency: null,
            dateIso: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : null,
          }));
        })(),
      );
    }

    if (requestedGroups.has('pages')) {
      groupTasks.set('pages', Promise.resolve(searchAppPages(rawQ, limit)));
    }

    const entries = Array.from(groupTasks.entries());
    const resolvedArrays = await Promise.all(entries.map(([, promise]) => promise));

    const groups: SearchResultGroupDTO[] = [];
    let totalResults = 0;

    entries.forEach(([groupKey], index) => {
      const items = resolvedArrays[index] ?? [];
      if (items.length > 0) {
        groups.push({
          group: groupKey,
          label: SEARCH_GROUP_META[groupKey].label,
          items,
          totalMatched: items.length,
        });
        totalResults += items.length;
      }
    });

    return {
      query: rawQ,
      totalResults,
      groups,
      tookMs: Date.now() - startedAt,
    };
  }
}

export const searchService = new SearchService();
