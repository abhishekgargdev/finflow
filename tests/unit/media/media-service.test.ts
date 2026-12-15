import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildMediaFolder, MEDIA_LIMITS, MEDIA_RULES } from '@/constants/media';
import { clearEnvCache, getEnv } from '@/config/env';
import { buildCloudinaryPublicUrl, buildCloudinarySrcSet } from '@/lib/cloudinary-url';
import * as cloudinaryLib from '@/lib/cloudinary';
import { clearDomainEventSubscribersForTests, subscribeDomainEvent } from '@/lib/events';
import { BackgroundJobModel } from '@/lib/jobs/models';
import { MediaModel, MediaUploadIntentModel } from '@/modules/media/model';
import { mediaService } from '@/modules/media/service';
import { clearTestMongo, connectTestMongo, disconnectTestMongo } from '../../setup/mongo-memory';

const ORIGINAL_ENV = { ...process.env };

function setCloudinaryTestEnv(enabled: boolean) {
  if (enabled) {
    process.env.CLOUDINARY_CLOUD_NAME = 'finflow-test-cloud';
    process.env.CLOUDINARY_API_KEY = '123456789012345';
    process.env.CLOUDINARY_API_SECRET = 'super-secret-cloudinary-key-never-leaked';
    process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME = 'finflow-test-cloud';
  } else {
    delete process.env.CLOUDINARY_CLOUD_NAME;
    delete process.env.CLOUDINARY_API_KEY;
    delete process.env.CLOUDINARY_API_SECRET;
    delete process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  }
  clearEnvCache();
}

describe('MediaService & Cloudinary Core Integration', () => {
  beforeAll(async () => {
    await connectTestMongo();
  }, 60_000);

  beforeEach(async () => {
    await clearTestMongo();
    clearDomainEventSubscribersForTests();
    vi.restoreAllMocks();
    setCloudinaryTestEnv(false);
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    clearEnvCache();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await disconnectTestMongo();
  });

  it('builds sanitized workspace-scoped folders finflow/<env>/<workspaceId>/<kind>', () => {
    expect(buildMediaFolder('production', 'ws_abc123', 'receipt')).toBe(
      'finflow/production/ws_abc123/receipt',
    );
    expect(buildMediaFolder('development', '../evil/ws', 'avatar')).toBe(
      'finflow/development/evil_ws/avatar',
    );
  });

  it('builds optimized f_auto,q_auto Cloudinary public URLs, PDF page-1 thumbnails, and responsive srcset', () => {
    const coverUrl = buildCloudinaryPublicUrl('finflow/production/ws1/blog_cover/hero', {
      cloudName: 'finflow-cloud',
      width: 1200,
      crop: 'fill',
      gravity: 'auto',
    });
    expect(coverUrl).toBe(
      'https://res.cloudinary.com/finflow-cloud/image/upload/w_1200,c_fill,g_auto,fl_strip_profile,f_auto,q_auto/finflow/production/ws1/blog_cover/hero',
    );

    const pdfThumb = buildCloudinaryPublicUrl('finflow/production/ws1/document/stmt', {
      cloudName: 'finflow-cloud',
      page: 1,
      width: 480,
      format: 'jpg',
    });
    expect(pdfThumb).toContain('pg_1,w_480,c_limit,fl_strip_profile,f_jpg,q_auto');

    const srcSet = buildCloudinarySrcSet('finflow/production/ws1/blog_cover/hero', [400, 800], {
      cloudName: 'finflow-cloud',
    });
    expect(srcSet).toContain('w_400');
    expect(srcSet).toContain('w_800');
    expect(srcSet).toContain(' 400w, ');
  });

  it('signs Cloudinary uploads with EXIF stripping, folder lock, no leaked secret, and enforces adminOnly kinds', async () => {
    setCloudinaryTestEnv(true);

    await expect(
      mediaService.createUploadSignature(
        { userId: 'u1', workspaceId: 'ws1', userRole: 'user' },
        {
          kind: 'blog_cover',
          fileName: 'cover.webp',
          mimeType: 'image/webp',
          sizeBytes: 120_000,
        },
      ),
    ).rejects.toThrow(/administrators/i);

    await expect(
      mediaService.createUploadSignature(
        { userId: 'u1', workspaceId: 'ws1', userRole: 'user' },
        {
          kind: 'avatar',
          fileName: 'huge.png',
          mimeType: 'image/png',
          sizeBytes: MEDIA_RULES.avatar.maxBytes + 1,
        },
      ),
    ).rejects.toThrow(/maximum file size/i);

    const signed = await mediaService.createUploadSignature(
      { userId: 'u1', workspaceId: 'ws1', userRole: 'user' },
      {
        kind: 'receipt',
        fileName: 'bill.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 150_000,
      },
    );

    const expectedEnv = getEnv().NODE_ENV.toLowerCase();
    expect(signed.mode).toBe('cloudinary');
    expect(signed.folder).toBe(`finflow/${expectedEnv}/ws1/receipt`);
    expect(signed.publicId.startsWith(`finflow/${expectedEnv}/ws1/receipt/`)).toBe(true);
    expect(signed.deliveryType).toBe('authenticated');
    expect(signed.signature).toBeTruthy();
    expect(signed.signedParams.exif).toBe('false');
    expect(signed.signedParams.image_metadata).toBe('false');
    expect(JSON.stringify(signed)).not.toContain('super-secret-cloudinary-key-never-leaked');
  });

  it('verifies folder ownership on registerUpload, emits media.uploaded, and authorizes private delivery URLs', async () => {
    setCloudinaryTestEnv(true);

    vi.spyOn(cloudinaryLib, 'fetchCloudinaryAsset').mockResolvedValue({
      publicId: 'finflow/test/ws1/document/doc-1',
      resourceType: 'image',
      deliveryType: 'authenticated',
      format: 'pdf',
      bytes: 512_000,
      width: 595,
      height: 842,
      secureUrl: 'https://res.cloudinary.com/finflow-test-cloud/image/authenticated/s--sig--/v1/doc.pdf',
      createdAt: new Date().toISOString(),
    });

    const events: string[] = [];
    subscribeDomainEvent('media.uploaded', (ev) => {
      events.push(`${ev.payload.workspaceId}:${ev.payload.kind}:${ev.payload.bytes}`);
    });

    const signed = await mediaService.createUploadSignature(
      { userId: 'u1', workspaceId: 'ws1', userRole: 'user' },
      {
        kind: 'document',
        fileName: 'tax-return.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 512_000,
      },
    );

    // Reject cross-workspace or spoofed publicId outside user's workspace folder
    await expect(
      mediaService.registerUpload(
        { userId: 'u1', workspaceId: 'ws1', userRole: 'user' },
        {
          intentId: signed.intentId,
          publicId: 'finflow/test/other-ws/document/hijacked',
          format: 'pdf',
          bytes: 512_000,
          originalName: 'tax-return.pdf',
        },
      ),
    ).rejects.toThrow(/workspace folder/i);

    const registered = await mediaService.registerUpload(
      { userId: 'u1', workspaceId: 'ws1', userRole: 'user' },
      {
        intentId: signed.intentId,
        publicId: signed.publicId,
        format: 'pdf',
        bytes: 512_000,
        originalName: 'tax-return.pdf',
        mimeType: 'application/pdf',
      },
    );

    expect(registered.deliveryType).toBe('authenticated');
    expect(registered.deliveryUrl).toContain('res.cloudinary.com/finflow-test-cloud');
    expect(registered.deliveryUrl).toContain('s--');
    expect(registered.thumbnailUrl).toContain('pg_1');
    expect(registered.thumbnailUrl).toContain('f_jpg');
    expect(events).toEqual(['ws1:document:512000']);

    // Other workspace cannot access private authenticated asset
    await expect(
      mediaService.getDeliveryUrl({ userId: 'u2', workspaceId: 'ws2' }, registered.id),
    ).rejects.toThrow(/not found/i);

    const savedDoc = await MediaModel.findOne({ _id: registered.id, workspaceId: 'ws1' }).lean();
    expect(savedDoc).not.toBeNull();
    await expect(
      mediaService.getDeliveryUrl(
        { userId: 'u2', workspaceId: 'ws2' },
        savedDoc as unknown as Parameters<typeof mediaService.getDeliveryUrl>[1],
      ),
    ).rejects.toThrow(/permission/i);
  });

  it('queues background delete jobs on transient Cloudinary errors and completes them in retryPendingDeletions', async () => {
    setCloudinaryTestEnv(true);
    vi.spyOn(cloudinaryLib, 'fetchCloudinaryAsset').mockResolvedValue(null);

    const deleteSpy = vi
      .spyOn(cloudinaryLib, 'deleteCloudinaryAsset')
      .mockRejectedValueOnce(new Error('Cloudinary 503 unavailable'))
      .mockResolvedValueOnce({ deleted: true, result: 'ok' });

    const signed = await mediaService.createUploadSignature(
      { userId: 'u1', workspaceId: 'ws1', userRole: 'user' },
      {
        kind: 'receipt',
        fileName: 'coffee.png',
        mimeType: 'image/png',
        sizeBytes: 32_000,
      },
    );

    const asset = await mediaService.registerUpload(
      { userId: 'u1', workspaceId: 'ws1', userRole: 'user' },
      {
        intentId: signed.intentId,
        publicId: signed.publicId,
        format: 'png',
        bytes: 32_000,
        originalName: 'coffee.png',
        mimeType: 'image/png',
      },
    );

    const firstAttempt = await mediaService.delete({ userId: 'u1', workspaceId: 'ws1' }, asset.id);
    expect(firstAttempt.deleted).toBe(false);
    expect(firstAttempt.status).toBe('pending_delete');

    const queuedJob = await BackgroundJobModel.findOne({ 'payload.mediaId': asset.id }).lean();
    expect(queuedJob?.type).toBe('media_delete');
    expect(queuedJob?.status).toBe('queued');

    const retrySummary = await mediaService.retryPendingDeletions(
      10,
      new Date(Date.now() + 10 * 60 * 1000),
    );
    expect(retrySummary).toEqual({ processed: 1, succeeded: 1, failed: 0 });
    expect(deleteSpy).toHaveBeenCalledTimes(2);

    const completedJob = await BackgroundJobModel.findOne({ 'payload.mediaId': asset.id }).lean();
    expect(completedJob?.status).toBe('completed');
    const updatedMedia = await MediaModel.findOne({ _id: asset.id, workspaceId: 'ws1' }).lean();
    expect(updatedMedia?.status).toBe('deleted');
  });

  it('cleans up orphaned intents older than 24 hours and expired temporary import_file uploads', async () => {
    const scope = { userId: 'u1', workspaceId: 'ws1', userRole: 'user' as const };
    const signed = await mediaService.createUploadSignature(scope, {
      kind: 'receipt',
      fileName: 'abandoned.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 10_000,
    });

    // Age the pending intent past the 24h orphan window
    const past25h = new Date(Date.now() - (MEDIA_LIMITS.ORPHAN_AGE_HOURS + 1) * 60 * 60 * 1000);
    await MediaUploadIntentModel.updateOne(
      { _id: signed.intentId, workspaceId: 'ws1' },
      { $set: { createdAt: past25h, updatedAt: past25h, expiresAt: past25h } },
      { timestamps: false, overwriteImmutable: true },
    );

    // Create an expired temporary import_file asset
    const importSigned = await mediaService.createUploadSignature(scope, {
      kind: 'import_file',
      fileName: 'statement.csv',
      mimeType: 'text/csv',
      sizeBytes: 4096,
    });
    const importAsset = await mediaService.registerUpload(scope, {
      intentId: importSigned.intentId,
      publicId: importSigned.publicId,
      format: 'csv',
      bytes: 4096,
      originalName: 'statement.csv',
      mimeType: 'text/csv',
      localDataUrl: 'data:text/csv;base64,Zm9vLGJhcg==',
    });

    await MediaModel.updateOne(
      { _id: importAsset.id, workspaceId: 'ws1' },
      { $set: { expiresAt: new Date(Date.now() - 60_000) } },
    );

    const cleanup = await mediaService.cleanupOrphanedUploads(new Date());
    expect(cleanup.orphanedIntentsCleaned).toBe(1);
    expect(cleanup.expiredTempFilesDeleted).toBe(1);

    const cleanedIntent = await MediaUploadIntentModel.findOne({
      _id: signed.intentId,
      workspaceId: 'ws1',
    }).lean();
    expect(cleanedIntent?.status).toBe('cleaned');
    const deletedImport = await MediaModel.findOne({
      _id: importAsset.id,
      workspaceId: 'ws1',
    }).lean();
    expect(deletedImport?.status).toBe('deleted');
  });

  it('reports workspace storage usage and triggers isNearLimit alert at 80% quota', async () => {
    setCloudinaryTestEnv(true);
    vi.spyOn(cloudinaryLib, 'fetchCloudinaryPlanUsage').mockResolvedValue({
      configured: true,
      planName: 'Free',
      usedBytes: 850_000_000,
      limitBytes: 1_000_000_000,
      usagePct: 85,
      resourcesCount: 42,
    });

    const usage = await mediaService.usage('ws-quota-test');
    expect(usage.cloudinaryConfigured).toBe(true);
    expect(usage.usagePct).toBe(85);
    expect(usage.warningThresholdPct).toBe(80);
    expect(usage.isNearLimit).toBe(true);
  });
});
