import mongoose, { Schema, type Model } from 'mongoose';
import { http, HttpResponse } from 'msw';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BaseRepository, type SoftDeletableDocument } from '@/lib/base-repository';
import {
  emitDomainEvent,
  drainOutboxEvents,
  OutboxEventModel,
  subscribeDomainEvent,
} from '@/lib/events';
import { executeDefinedJob } from '@/lib/jobs';
import { workspaceAuditPlugin } from '@/lib/mongoose-plugins';
import { runWithRequestContext } from '@/lib/request-context';
import { fxService } from '@/modules/fx';
import { workspaceService } from '@/modules/workspaces';
import { clearTestMongo, connectTestMongo, disconnectTestMongo } from '../../setup/mongo-memory';
import { mswServer } from '../../setup/msw-server';

interface TestLedgerItem extends SoftDeletableDocument {
  title: string;
  amountMinor: number;
}

const TestLedgerItemSchema = new Schema<TestLedgerItem>(
  {
    userId: { type: String, required: true, index: true },
    title: { type: String, required: true },
    amountMinor: { type: Number, required: true },
  },
  { timestamps: true },
);

TestLedgerItemSchema.plugin(workspaceAuditPlugin, { requireWorkspaceId: true });

const TestLedgerItemModel: Model<TestLedgerItem> =
  (mongoose.models.FoundationTestLedgerItem as Model<TestLedgerItem> | undefined) ??
  mongoose.model<TestLedgerItem>('FoundationTestLedgerItem', TestLedgerItemSchema);

class TestLedgerRepository extends BaseRepository<TestLedgerItem> {
  constructor() {
    super(TestLedgerItemModel, {
      allowedSortFields: ['amountMinor', 'createdAt'],
    });
  }
}

const testLedgerRepo = new TestLedgerRepository();

describe('Foundations Integration: Workspaces Tenancy, Plugins, Outbox, FX & Jobs', () => {
  beforeAll(async () => {
    await connectTestMongo();
  }, 60_000);

  beforeEach(async () => {
    await clearTestMongo();
    mswServer.use(
      http.get('https://open.er-api.com/v6/latest/:base', ({ params }) => {
        const base = String(params.base ?? 'INR');
        return HttpResponse.json({
          result: 'success',
          base_code: base,
          rates: {
            INR: base === 'INR' ? 1 : 85.0,
            USD: base === 'USD' ? 1 : 0.011765,
            EUR: 0.0108,
            GBP: 0.0092,
            JPY: 1.78,
            AUD: 0.018,
            CAD: 0.0164,
            SGD: 0.0157,
            AED: 0.0432,
          },
        });
      }),
    );
  });

  afterAll(async () => {
    await disconnectTestMongo();
  });

  it('auto-provisions personal workspace, isolates tenant queries, and blocks missing workspaceId', async () => {
    const wsA = await workspaceService.ensurePersonalWorkspaceForUser('user-A', { name: 'Alpha' });
    const wsB = await workspaceService.ensurePersonalWorkspaceForUser('user-B', { name: 'Beta' });

    expect(wsA.workspaceId).not.toBe(wsB.workspaceId);
    expect(wsA.role).toBe('owner');
    expect(wsA.financialYearStartMonth).toBe(4);

    // Calling again is idempotent and returns the same personal workspace
    const wsA2 = await workspaceService.ensurePersonalWorkspaceForUser('user-A');
    expect(wsA2.workspaceId).toBe(wsA.workspaceId);

    // Repository rejects writes lacking workspaceId when request context has none
    await expect(
      testLedgerRepo.create('user-A', { title: 'Unscoped item', amountMinor: 1000 }),
    ).rejects.toThrow(/workspaceId/i);

    // Mongoose plugin blocks direct unscoped queries lacking workspaceId
    await expect(TestLedgerItemModel.find({}).exec()).rejects.toThrow(/workspaceId/i);

    // Create records inside separate workspaces
    const itemA = await testLedgerRepo.create(
      { userId: 'user-A', workspaceId: wsA.workspaceId },
      { title: 'Workspace A Rent', amountMinor: 25000_00 },
    );
    await testLedgerRepo.create(
      { userId: 'user-B', workspaceId: wsB.workspaceId },
      { title: 'Workspace B Rent', amountMinor: 35000_00 },
    );

    expect(itemA.workspaceId).toBe(wsA.workspaceId);
    expect(itemA.createdBy).toBe('user-A');
    expect(itemA.version).toBe(1);

    // Request context automatically scopes BaseRepository and Mongoose queries to active workspace
    const pagedA = await runWithRequestContext(
      {
        requestId: 'req-a',
        userId: 'user-A',
        workspaceId: wsA.workspaceId,
        role: 'owner',
        ipHash: 'test-ip-hash',
        userAgent: 'vitest',
      },
      () => testLedgerRepo.findPaginated('user-A'),
    );
    expect(pagedA.items).toHaveLength(1);
    expect(pagedA.items[0]?.title).toBe('Workspace A Rent');
  });

  it('enforces optimistic concurrency on workspace PATCH and queues fx_recalc on baseCurrency change', async () => {
    const ws = await workspaceService.ensurePersonalWorkspaceForUser('user-cur', {
      baseCurrency: 'INR',
    });

    const updated = await workspaceService.updateCurrentWorkspace(
      { userId: 'user-cur', workspaceId: ws.workspaceId },
      { baseCurrency: 'USD', expectedVersion: 1 },
    );

    expect(updated.baseCurrency).toBe('USD');
    expect(updated.version).toBe(2);
    expect(updated.fxRecalculationJobId).toBeDefined();

    // Reusing stale expectedVersion: 1 must reject with 409 CONFLICT + currentDocument
    await expect(
      workspaceService.updateCurrentWorkspace(
        { userId: 'user-cur', workspaceId: ws.workspaceId },
        { name: 'Stale Rename', expectedVersion: 1 },
      ),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('persists durable outbox events, runs registered FX daily job, and converts minor units via FxService', async () => {
    const delivered: string[] = [];
    const unsub = subscribeDomainEvent('fx.rates.updated', (evt) => {
      delivered.push(`${evt.payload.baseCurrency}:${evt.payload.dateKey}`);
    });

    await OutboxEventModel.create({
      eventId: 'outbox-test-1',
      name: 'fx.rates.updated',
      workspaceId: null,
      payload: {
        baseCurrency: 'INR',
        dateKey: '2026-04-01',
        quotesCount: 9,
        source: 'test',
      },
      status: 'pending',
      attempts: 0,
      maxAttempts: 5,
      nextRetryAt: new Date(Date.now() - 1000),
    });

    const drainResult = await drainOutboxEvents(10);
    expect(drainResult.processed).toBe(1);
    expect(delivered).toContain('INR:2026-04-01');

    const jobRes = await executeDefinedJob('fx-daily-refresh', { trigger: 'manual' });
    expect(jobRes.status).toBe('success');

    const converted = await fxService.convertMinor({
      amountMinor: 10000_00, // ₹10,000.00
      fromCurrency: 'INR',
      toCurrency: 'USD',
    });
    expect(converted.convertedMinor).toBeGreaterThan(0);
    expect(converted.rate).toBeGreaterThan(0);

    await emitDomainEvent(
      'workspace.updated',
      {
        workspaceId: 'ws-outbox',
        userId: 'user-outbox',
        previousBaseCurrency: 'INR',
        newBaseCurrency: 'USD',
        changedFields: ['baseCurrency'],
      },
      { durable: true },
    );
    const outboxCompletedCount = await OutboxEventModel.countDocuments({
      status: 'completed',
    }).exec();
    expect(outboxCompletedCount).toBeGreaterThanOrEqual(2);

    unsub();
  });
});
