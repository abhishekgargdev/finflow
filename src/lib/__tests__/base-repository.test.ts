import { describe, expect, it } from 'vitest';
import { BaseRepository, type SoftDeletableDocument } from '@/lib/base-repository';
import { runWithRequestContext } from '@/lib/request-context';
import { AccountModel } from '@/modules/accounts/model';
import { CategoryModel, TagModel } from '@/modules/categories/model';
import { BudgetModel, ExpenseModel } from '@/modules/expenses/model';
import { ImportJobModel } from '@/modules/import-export/model';
import { IncomeModel } from '@/modules/income/model';
import { HoldingModel, InvestmentTransactionModel } from '@/modules/investments/model';
import { LoanModel } from '@/modules/loans/model';
import { MediaModel } from '@/modules/media/model';
import { AssetModel, LiabilityModel } from '@/modules/networth/model';
import { WorkspaceModel } from '@/modules/workspaces/model';

class TestRepo<TDoc extends SoftDeletableDocument> extends BaseRepository<TDoc> {
  public inspectFilter(userId: string, extra: Record<string, unknown> = {}) {
    return this.buildScopeFilter(userId, extra);
  }
}

describe('BaseRepository workspaceId schema-aware scoping', () => {
  it('omits workspaceId from filters for user-scoped models that lack a workspaceId schema path', async () => {
    const models = [
      AccountModel,
      CategoryModel,
      TagModel,
      IncomeModel,
      ExpenseModel,
      BudgetModel,
      LoanModel,
      HoldingModel,
      InvestmentTransactionModel,
      AssetModel,
      LiabilityModel,
      ImportJobModel,
    ] as const;

    await runWithRequestContext(
      {
        requestId: 'req-1',
        ipHash: 'hash',
        userAgent: 'vitest',
        userId: 'user-123',
        workspaceId: 'ws-456',
        role: 'owner',
      },
      async () => {
        for (const model of models) {
          const repo = new TestRepo(model as unknown as typeof AccountModel);
          const filter = repo.inspectFilter('user-123', { _id: '675f00000000000000000001' });
          expect(filter.userId, model.modelName).toBe('user-123');
          expect(filter.deletedAt, model.modelName).toBeNull();
          expect('workspaceId' in filter, `${model.modelName} must not filter by workspaceId`).toBe(
            false,
          );
        }
      },
    );
  });

  it('keeps strict workspaceId filtering for workspace-scoped models that define workspaceId', async () => {
    const models = [MediaModel, WorkspaceModel] as const;

    await runWithRequestContext(
      {
        requestId: 'req-2',
        ipHash: 'hash',
        userAgent: 'vitest',
        userId: 'user-123',
        workspaceId: 'ws-456',
        role: 'owner',
      },
      async () => {
        for (const model of models) {
          const repo = new TestRepo(model as unknown as typeof AccountModel);
          const filter = repo.inspectFilter('user-123', { _id: '675f00000000000000000001' });
          expect(filter.userId, model.modelName).toBe('user-123');
          expect(filter.workspaceId, `${model.modelName} must filter by workspaceId`).toBe(
            'ws-456',
          );
        }
      },
    );
  });
});
