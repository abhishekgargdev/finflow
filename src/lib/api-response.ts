import { NextResponse } from 'next/server';
import { HTTP_STATUS } from '@/constants/errors';
import { normalizeError } from '@/lib/errors';
import type { ApiEnvelope, ApiMeta, PaginationMeta } from '@/types/api';

function buildMeta(requestId: string, durationMs?: number, pagination?: PaginationMeta): ApiMeta {
  return {
    requestId,
    timestamp: new Date().toISOString(),
    ...(durationMs !== undefined ? { durationMs } : {}),
    ...(pagination ? { pagination } : {}),
  };
}

/**
 * Returns a standard success API envelope { success, data, error, meta }.
 */
export function apiSuccess<T>(
  data: T,
  options: {
    status?: number;
    requestId?: string;
    durationMs?: number;
    pagination?: PaginationMeta;
    headers?: HeadersInit;
  } = {},
): NextResponse<ApiEnvelope<T>> {
  const body: ApiEnvelope<T> = {
    success: true,
    data,
    error: null,
    meta: buildMeta(options.requestId ?? crypto.randomUUID(), options.durationMs, options.pagination),
  };

  return NextResponse.json(body, {
    status: options.status ?? HTTP_STATUS.OK,
    headers: options.headers,
  });
}

/**
 * Returns a 201 Created API envelope.
 */
export function apiCreated<T>(
  data: T,
  options: { requestId?: string; durationMs?: number; headers?: HeadersInit } = {},
): NextResponse<ApiEnvelope<T>> {
  return apiSuccess(data, { ...options, status: HTTP_STATUS.CREATED });
}

/**
 * Returns a paginated list response with consistent pagination metadata.
 */
export function apiPaginated<T>(
  items: T[],
  pagination: PaginationMeta,
  options: { requestId?: string; durationMs?: number; headers?: HeadersInit } = {},
): NextResponse<ApiEnvelope<T[]>> {
  return apiSuccess(items, {
    ...options,
    status: HTTP_STATUS.OK,
    pagination,
  });
}

/**
 * Normalizes any error into the standard API failure envelope with safe status code.
 */
export function apiError(
  error: unknown,
  options: { requestId?: string; durationMs?: number; headers?: HeadersInit } = {},
): NextResponse<ApiEnvelope<null>> {
  const normalized = normalizeError(error);
  const body: ApiEnvelope<null> = {
    success: false,
    data: null,
    error: {
      code: normalized.code,
      message: normalized.message,
      ...(normalized.details ? { details: normalized.details } : {}),
    },
    meta: buildMeta(options.requestId ?? crypto.randomUUID(), options.durationMs),
  };

  return NextResponse.json(body, {
    status: normalized.statusCode,
    headers: options.headers,
  });
}
