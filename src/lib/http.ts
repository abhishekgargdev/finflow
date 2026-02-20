import { ERROR_CODES, type ErrorCode } from '@/constants/errors';
import { ROUTES } from '@/constants/routes';
import type { ApiEnvelope, ApiMeta } from '@/types/api';

export class HttpClientError extends Error {
  public readonly status: number;
  public readonly code: ErrorCode;
  public readonly details?: Record<string, unknown>;
  public readonly requestId?: string;

  constructor(
    message: string,
    status: number,
    code: ErrorCode = ERROR_CODES.INTERNAL_ERROR,
    details?: Record<string, unknown>,
    requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

/** Standard alias preferred across hooks and data boundaries. */
export { HttpClientError as ApiError };

export interface HttpRequestOptions {
  params?: Record<string, string | number | boolean | undefined | null>;
  headers?: Record<string, string>;
  timeoutMs?: number;
  signal?: AbortSignal;
  retries?: number;
  /** De-duplicate identical in-flight GET requests (defaults to true when no custom AbortSignal is provided). */
  dedupe?: boolean;
  /** Skip automatic /login?next= redirect on HTTP 401 (used by public probes and auth screens). */
  skipAuthRedirect?: boolean;
}

export interface HttpResult<T> {
  data: T;
  meta: ApiMeta;
}

const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_GET_RETRIES = 2;

const inflightGetRequests = new Map<string, Promise<HttpResult<unknown>>>();
let redirectScheduled = false;

function buildUrl(
  path: string,
  params?: Record<string, string | number | boolean | undefined | null>,
): string {
  if (!params) return path;
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.set(key, String(value));
    }
  }
  const query = searchParams.toString();
  return query ? `${path}${path.includes('?') ? '&' : '?'}${query}` : path;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function maybeRedirectOnUnauthorized(path: string, skipAuthRedirect?: boolean): void {
  if (skipAuthRedirect || typeof window === 'undefined' || redirectScheduled) return;
  if (path.startsWith('/api/auth/')) return;

  const currentPath = window.location.pathname;
  const authPaths: string[] = [
    ROUTES.LOGIN,
    ROUTES.SIGNUP,
    ROUTES.FORGOT_PASSWORD,
    ROUTES.RESET_PASSWORD,
    ROUTES.VERIFY_EMAIL,
    ROUTES.TWO_FA_CHALLENGE,
    ROUTES.ACCOUNT_LOCKED,
    ROUTES.SESSION_EXPIRED,
  ];
  if (authPaths.some((prefix) => currentPath.startsWith(prefix))) return;

  // Only redirect from authenticated workspace segments, never public marketing pages
  const isProtectedArea =
    currentPath.startsWith('/dashboard') ||
    currentPath.startsWith('/accounts') ||
    currentPath.startsWith('/income') ||
    currentPath.startsWith('/expenses') ||
    currentPath.startsWith('/categories') ||
    currentPath.startsWith('/budgets') ||
    currentPath.startsWith('/bills') ||
    currentPath.startsWith('/calendar') ||
    currentPath.startsWith('/loans') ||
    currentPath.startsWith('/investments') ||
    currentPath.startsWith('/net-worth') ||
    currentPath.startsWith('/groups') ||
    currentPath.startsWith('/reports') ||
    currentPath.startsWith('/advisor') ||
    currentPath.startsWith('/documents') ||
    currentPath.startsWith('/import-export') ||
    currentPath.startsWith('/notifications') ||
    currentPath.startsWith('/activity') ||
    currentPath.startsWith('/trash') ||
    currentPath.startsWith('/settings') ||
    currentPath.startsWith('/admin');

  if (!isProtectedArea) return;

  redirectScheduled = true;
  const next = encodeURIComponent(`${currentPath}${window.location.search}`);
  window.location.assign(`${ROUTES.LOGIN}?next=${next}`);
}

async function executeRequest<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  url: string,
  path: string,
  body?: unknown,
  options: HttpRequestOptions = {},
): Promise<HttpResult<T>> {
  if (isBrowserOffline()) {
    throw new HttpClientError(
      'You appear to be offline. Reconnect to the internet and try again.',
      0,
      ERROR_CODES.EXTERNAL_SERVICE_ERROR,
    );
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRetries = method === 'GET' ? (options.retries ?? DEFAULT_GET_RETRIES) : 0;

  let attempt = 0;
  while (true) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const onExternalAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
      const response = await fetch(url, {
        method,
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          'X-Requested-With': 'FinFlow',
          ...(!isFormData && body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...options.headers,
        },
        body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      const contentType = response.headers.get('content-type') ?? '';
      const parsed = contentType.includes('application/json')
        ? ((await response.json()) as ApiEnvelope<T>)
        : null;

      if (!response.ok || !parsed || !parsed.success) {
        const errorCode = parsed?.error?.code ?? ERROR_CODES.INTERNAL_ERROR;
        const message = parsed?.error?.message ?? `Request failed with status ${response.status}`;
        const err = new HttpClientError(
          message,
          response.status,
          errorCode,
          parsed?.error?.details,
          parsed?.meta?.requestId,
        );

        if (response.status === 401) {
          maybeRedirectOnUnauthorized(path, options.skipAuthRedirect);
          throw err;
        }

        const retryableStatus = response.status >= 500 || response.status === 429;
        if (attempt < maxRetries && retryableStatus) {
          attempt += 1;
          await sleep(250 * 2 ** (attempt - 1));
          continue;
        }
        throw err;
      }

      return {
        data: parsed.data as T,
        meta: parsed.meta,
      };
    } catch (error) {
      if (error instanceof HttpClientError) {
        throw error;
      }

      const isAbort = error instanceof DOMException && error.name === 'AbortError';
      if (isAbort && options.signal?.aborted) {
        throw new HttpClientError('Request cancelled', 0, ERROR_CODES.INTERNAL_ERROR);
      }

      if (attempt < maxRetries && !isBrowserOffline()) {
        attempt += 1;
        await sleep(250 * 2 ** (attempt - 1));
        continue;
      }

      throw new HttpClientError(
        isBrowserOffline()
          ? 'You appear to be offline. Reconnect to the internet and try again.'
          : isAbort
            ? 'Request timed out. Please try again.'
            : 'Network error. Check your connection.',
        0,
        ERROR_CODES.EXTERNAL_SERVICE_ERROR,
      );
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onExternalAbort);
    }
  }
}

async function request<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
  options: HttpRequestOptions = {},
): Promise<HttpResult<T>> {
  const url = buildUrl(path, options.params);
  const canDedupe = method === 'GET' && options.dedupe !== false && !options.signal;

  if (canDedupe) {
    const existing = inflightGetRequests.get(url);
    if (existing) {
      return existing as Promise<HttpResult<T>>;
    }
    const promise = executeRequest<T>(method, url, path, body, options).finally(() => {
      inflightGetRequests.delete(url);
    });
    inflightGetRequests.set(url, promise as Promise<HttpResult<unknown>>);
    return promise;
  }

  return executeRequest<T>(method, url, path, body, options);
}

export interface SseStreamCallbacks<TEvent = Record<string, unknown>> {
  onEvent: (eventName: string, payload: TEvent) => void;
  signal?: AbortSignal;
}

async function streamPost<TEvent = Record<string, unknown>>(
  path: string,
  body: unknown,
  callbacks: SseStreamCallbacks<TEvent>,
): Promise<void> {
  if (isBrowserOffline()) {
    throw new HttpClientError(
      'You are offline. Reconnect before starting a stream.',
      0,
      ERROR_CODES.EXTERNAL_SERVICE_ERROR,
    );
  }

  const response = await fetch(path, {
    method: 'POST',
    credentials: 'include',
    headers: {
      Accept: 'text/event-stream',
      'Content-Type': 'application/json',
      'X-Requested-With': 'FinFlow',
    },
    body: JSON.stringify(body),
    signal: callbacks.signal,
  });

  if (!response.ok) {
    const contentType = response.headers.get('content-type') ?? '';
    const parsed = contentType.includes('application/json')
      ? ((await response.json()) as ApiEnvelope<unknown>)
      : null;
    if (response.status === 401) {
      maybeRedirectOnUnauthorized(path, false);
    }
    throw new HttpClientError(
      parsed?.error?.message ?? `Stream request failed with status ${response.status}`,
      response.status,
      parsed?.error?.code ?? ERROR_CODES.INTERNAL_ERROR,
      parsed?.error?.details,
      parsed?.meta?.requestId,
    );
  }

  if (!response.body) {
    throw new HttpClientError(
      'Streaming response body is unavailable',
      0,
      ERROR_CODES.EXTERNAL_SERVICE_ERROR,
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let currentEvent = 'message';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';

    for (const block of blocks) {
      let eventName = currentEvent;
      const dataLines: string[] = [];
      for (const rawLine of block.split('\n')) {
        if (rawLine.startsWith('event:')) {
          eventName = rawLine.slice(6).trim();
        } else if (rawLine.startsWith('data:')) {
          dataLines.push(rawLine.slice(5).trim());
        }
      }
      currentEvent = 'message';
      if (dataLines.length === 0) continue;
      const joined = dataLines.join('\n');
      try {
        const payload = JSON.parse(joined) as TEvent;
        callbacks.onEvent(eventName, payload);
      } catch {
        // Ignore malformed non-JSON SSE heartbeat frames
      }
    }
  }
}

export interface BlobDownloadResult {
  blob: Blob;
  filename: string;
  contentType: string;
}

function parseContentDispositionFilename(headerValue: string | null, fallback: string): string {
  if (!headerValue) return fallback;
  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(headerValue);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]).replace(/["/\\]/g, '_');
    } catch {
      // fall through
    }
  }
  const simpleMatch = /filename="?([^";]+)"?/i.exec(headerValue);
  if (simpleMatch?.[1]) {
    return simpleMatch[1].trim().replace(/["/\\]/g, '_');
  }
  return fallback;
}

async function requestBlob(
  method: 'GET' | 'POST',
  path: string,
  body?: unknown,
  options: HttpRequestOptions & { fallbackFilename?: string } = {},
): Promise<BlobDownloadResult> {
  if (isBrowserOffline()) {
    throw new HttpClientError(
      'You appear to be offline. Reconnect to download files.',
      0,
      ERROR_CODES.EXTERNAL_SERVICE_ERROR,
    );
  }

  const url = buildUrl(path, options.params);
  const timeoutMs = options.timeoutMs ?? 60_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const response = await fetch(url, {
      method,
      credentials: 'include',
      headers: {
        'X-Requested-With': 'FinFlow',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') ?? 'application/octet-stream';
    if (!response.ok) {
      if (response.status === 401) {
        maybeRedirectOnUnauthorized(path, options.skipAuthRedirect);
      }
      const parsed = contentType.includes('application/json')
        ? ((await response.json()) as ApiEnvelope<unknown>)
        : null;
      throw new HttpClientError(
        parsed?.error?.message ?? `Download failed with status ${response.status}`,
        response.status,
        parsed?.error?.code ?? ERROR_CODES.INTERNAL_ERROR,
        parsed?.error?.details,
        parsed?.meta?.requestId,
      );
    }

    const blob = await response.blob();
    const filename = parseContentDispositionFilename(
      response.headers.get('content-disposition'),
      options.fallbackFilename ?? 'finflow-download',
    );
    return { blob, filename, contentType };
  } catch (error) {
    if (error instanceof HttpClientError) throw error;
    const isAbort = error instanceof DOMException && error.name === 'AbortError';
    throw new HttpClientError(
      isAbort ? 'Download timed out. Please try again.' : 'Download failed. Check your connection.',
      0,
      ERROR_CODES.EXTERNAL_SERVICE_ERROR,
    );
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }
}

function uploadFormDataWithProgress<T>(
  method: 'POST' | 'PATCH',
  path: string,
  formData: FormData,
  options: {
    onProgress?: (percent: number) => void;
    timeoutMs?: number;
    signal?: AbortSignal;
  } = {},
): Promise<HttpResult<T>> {
  return new Promise((resolve, reject) => {
    if (isBrowserOffline()) {
      reject(
        new HttpClientError(
          'You appear to be offline. Reconnect before uploading.',
          0,
          ERROR_CODES.EXTERNAL_SERVICE_ERROR,
        ),
      );
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open(method, path, true);
    xhr.withCredentials = true;
    xhr.timeout = options.timeoutMs ?? 60_000;
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('X-Requested-With', 'FinFlow');

    const onAbort = () => xhr.abort();
    options.signal?.addEventListener('abort', onAbort, { once: true });

    const cleanup = () => {
      options.signal?.removeEventListener('abort', onAbort);
    };

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const percent = Math.min(99, Math.round((event.loaded / event.total) * 100));
        options.onProgress?.(percent);
      }
    };

    xhr.onload = () => {
      cleanup();
      options.onProgress?.(100);
      let parsed: ApiEnvelope<T> | null = null;
      try {
        parsed = JSON.parse(xhr.responseText) as ApiEnvelope<T>;
      } catch {
        parsed = null;
      }

      if (xhr.status === 401) {
        maybeRedirectOnUnauthorized(path, false);
      }

      if (xhr.status < 200 || xhr.status >= 300 || !parsed || !parsed.success) {
        reject(
          new HttpClientError(
            parsed?.error?.message ?? `Upload failed with status ${xhr.status}`,
            xhr.status,
            parsed?.error?.code ?? ERROR_CODES.INTERNAL_ERROR,
            parsed?.error?.details,
            parsed?.meta?.requestId,
          ),
        );
        return;
      }

      resolve({
        data: parsed.data as T,
        meta: parsed.meta,
      });
    };

    xhr.onerror = () => {
      cleanup();
      reject(
        new HttpClientError(
          'Upload failed. Check your connection.',
          0,
          ERROR_CODES.EXTERNAL_SERVICE_ERROR,
        ),
      );
    };

    xhr.ontimeout = () => {
      cleanup();
      reject(
        new HttpClientError(
          'Upload timed out. Please try again.',
          0,
          ERROR_CODES.EXTERNAL_SERVICE_ERROR,
        ),
      );
    };

    xhr.onabort = () => {
      cleanup();
      reject(new HttpClientError('Upload cancelled', 0, ERROR_CODES.INTERNAL_ERROR));
    };

    xhr.send(formData);
  });
}

/**
 * Typed client-side HTTP wrapper around the FinFlow API envelope.
 * Enforces timeout, abort, exponential retry + in-flight de-duplication for GETs,
 * offline detection, 401 redirect handling, SSE streaming, progress uploads, and blob downloads.
 */
export const http = {
  get: <T>(path: string, options?: HttpRequestOptions) => request<T>('GET', path, undefined, options),
  post: <T>(path: string, body?: unknown, options?: HttpRequestOptions) =>
    request<T>('POST', path, body, options),
  postFormData: <T>(path: string, formData: FormData, options?: HttpRequestOptions) =>
    request<T>('POST', path, formData, options),
  uploadFormDataWithProgress,
  put: <T>(path: string, body?: unknown, options?: HttpRequestOptions) =>
    request<T>('PUT', path, body, options),
  patch: <T>(path: string, body?: unknown, options?: HttpRequestOptions) =>
    request<T>('PATCH', path, body, options),
  delete: <T>(path: string, options?: HttpRequestOptions) =>
    request<T>('DELETE', path, undefined, options),
  deleteWithBody: <T>(path: string, body: unknown, options?: HttpRequestOptions) =>
    request<T>('DELETE', path, body, options),
  streamPost,
  downloadBlob: (
    path: string,
    options?: HttpRequestOptions & { fallbackFilename?: string },
  ) => requestBlob('GET', path, undefined, options),
  postBlob: (
    path: string,
    body?: unknown,
    options?: HttpRequestOptions & { fallbackFilename?: string },
  ) => requestBlob('POST', path, body, options),
};

export type NormalizedHttpError = HttpClientError;

/**
 * Convenience wrapper that resolves directly to response `data` (used by compact forms/hooks).
 */
export const httpClient = {
  get: async <T>(path: string, options?: HttpRequestOptions): Promise<T> =>
    (await http.get<T>(path, options)).data,
  post: async <T>(path: string, body?: unknown, options?: HttpRequestOptions): Promise<T> =>
    (await http.post<T>(path, body, options)).data,
  put: async <T>(path: string, body?: unknown, options?: HttpRequestOptions): Promise<T> =>
    (await http.put<T>(path, body, options)).data,
  patch: async <T>(path: string, body?: unknown, options?: HttpRequestOptions): Promise<T> =>
    (await http.patch<T>(path, body, options)).data,
  delete: async <T>(path: string, options?: HttpRequestOptions): Promise<T> =>
    (await http.delete<T>(path, options)).data,
};
