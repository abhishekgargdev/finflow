import { NextRequest, NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { GET as getOpenApiDocs } from '@/app/api/docs/route';
import { assertExpectedVersion } from '@/lib/concurrency';
import { ConflictError } from '@/lib/errors';
import { clearLocalIdempotencyStoreForTests } from '@/lib/idempotency';
import { can } from '@/lib/rbac';
import { withApi } from '@/lib/with-api';
import type { SessionUser } from '@/types/api';

const hoistedMocks = vi.hoisted(() => ({
  getSessionFromRequest: vi.fn(),
  verifyMutationOrigin: vi.fn(() => true),
}));

vi.mock('@/lib/auth', () => ({
  getSessionFromRequest: hoistedMocks.getSessionFromRequest,
  verifyMutationOrigin: hoistedMocks.verifyMutationOrigin,
}));

function buildPostRequest(url: string, body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

describe('API Infrastructure: Idempotency, Concurrency, RBAC & OpenAPI', () => {
  beforeEach(() => {
    clearLocalIdempotencyStoreForTests();
    vi.clearAllMocks();
    hoistedMocks.verifyMutationOrigin.mockReturnValue(true);
  });

  it('replays identical response on duplicate Idempotency-Key and returns 409 CONFLICT on payload mismatch', async () => {
    const actor: SessionUser = {
      id: 'user-idem-1',
      email: 'idem@finflow.app',
      name: 'Idem Tester',
      role: 'user',
      workspaceId: 'ws-idem-1',
      workspaceRole: 'owner',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
    };
    hoistedMocks.getSessionFromRequest.mockResolvedValue(actor);

    let executions = 0;
    const postHandler = withApi(
      async (_req, ctx) => {
        executions += 1;
        return NextResponse.json({
          success: true,
          data: { executions, amount: ctx.body.amount },
          error: null,
          meta: { requestId: ctx.requestId },
        });
      },
      {
        requireAuth: true,
        rateLimit: false,
        idempotent: true,
        permission: { action: 'create', resource: 'expense' },
        bodySchema: z.object({ amount: z.number().int().positive() }),
      },
    );

    const idemKey = 'idem-key-12345678';
    const emptyContext = { params: Promise.resolve({}) };
    const first = await postHandler(
      buildPostRequest(
        'http://localhost:3000/api/expenses',
        { amount: 5000 },
        { 'Idempotency-Key': idemKey },
      ),
      emptyContext,
    );
    expect(first.status).toBe(200);
    const firstJson = (await first.json()) as { data: { executions: number; amount: number } };
    expect(firstJson.data).toEqual({ executions: 1, amount: 5000 });

    // Retry with same key + identical payload -> replays cached body without re-executing handler
    const replay = await postHandler(
      buildPostRequest(
        'http://localhost:3000/api/expenses',
        { amount: 5000 },
        { 'Idempotency-Key': idemKey },
      ),
      emptyContext,
    );
    expect(replay.status).toBe(200);
    expect(replay.headers.get('X-Idempotent-Replayed')).toBe('true');
    const replayJson = (await replay.json()) as { data: { executions: number; amount: number } };
    expect(replayJson.data).toEqual({ executions: 1, amount: 5000 });
    expect(executions).toBe(1);

    // Reusing same Idempotency-Key with different payload -> 409 CONFLICT
    const mismatch = await postHandler(
      buildPostRequest(
        'http://localhost:3000/api/expenses',
        { amount: 9999 },
        { 'Idempotency-Key': idemKey },
      ),
      emptyContext,
    );
    expect(mismatch.status).toBe(409);
    const mismatchJson = (await mismatch.json()) as {
      success: boolean;
      error: { code: string };
    };
    expect(mismatchJson.success).toBe(false);
    expect(mismatchJson.error.code).toBe('CONFLICT');
    expect(executions).toBe(1);
  });

  it('enforces workspace RBAC permissions inside withApi() and can() helper', async () => {
    expect(can('owner', 'manage', 'workspace')).toBe(true);
    expect(can('editor', 'create', 'expense')).toBe(true);
    expect(can('editor', 'delete', 'workspace')).toBe(false);
    expect(can('viewer', 'read', 'expense')).toBe(true);
    expect(can('viewer', 'create', 'expense')).toBe(false);

    const viewerSession: SessionUser = {
      id: 'user-viewer',
      email: 'viewer@finflow.app',
      name: 'Viewer',
      role: 'user',
      workspaceId: 'ws-1',
      workspaceRole: 'viewer',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
    };
    hoistedMocks.getSessionFromRequest.mockResolvedValue(viewerSession);

    const guardedMutation = withApi(
      async () => NextResponse.json({ success: true, data: {}, error: null, meta: {} }),
      {
        requireAuth: true,
        rateLimit: false,
        permission: { action: 'update', resource: 'workspace' },
      },
    );

    const forbiddenRes = await guardedMutation(
      new NextRequest('http://localhost:3000/api/workspaces/current', { method: 'PATCH' }),
      { params: Promise.resolve({}) },
    );
    expect(forbiddenRes.status).toBe(403);
    const body = (await forbiddenRes.json()) as { error: { code: string } };
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('throws 409 CONFLICT with currentDocument when expectedVersion mismatches', () => {
    const doc = { _id: 'rec-1', version: 4, name: 'Personal Workspace' };
    expect(() => assertExpectedVersion(doc, 4, 'Workspace')).not.toThrow();

    try {
      assertExpectedVersion(doc, 3, 'Workspace');
      throw new Error('Expected ConflictError');
    } catch (error) {
      expect(error).toBeInstanceOf(ConflictError);
      const conflict = error as ConflictError;
      expect(conflict.statusCode).toBe(409);
      expect(conflict.details).toEqual({
        reason: 'VERSION_CONFLICT',
        expectedVersion: 3,
        currentDocument: doc,
      });
    }
  });

  it('serves OpenAPI 3.1.0 JSON at /api/docs in non-production and returns 404 in production', async () => {
    hoistedMocks.getSessionFromRequest.mockResolvedValue(null);

    const devRes = await getOpenApiDocs(new NextRequest('http://localhost:3000/api/docs'), {
      params: Promise.resolve({}),
    });
    expect(devRes.status).toBe(200);
    const spec = (await devRes.json()) as {
      openapi: string;
      paths: Record<string, unknown>;
    };
    expect(spec.openapi).toBe('3.1.0');
    expect(spec.paths['/api/workspaces/current']).toBeDefined();
    expect(spec.paths['/api/fx/rates']).toBeDefined();

    vi.stubEnv('NODE_ENV', 'production');
    try {
      const prodRes = await getOpenApiDocs(new NextRequest('http://localhost:3000/api/docs'), {
        params: Promise.resolve({}),
      });
      expect(prodRes.status).toBe(404);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
