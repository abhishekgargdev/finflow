import { ZodError } from 'zod';
import { ERROR_CODES, HTTP_STATUS, type ErrorCode } from '@/constants/errors';
import { getLocalizedErrorMessage } from '@/lib/i18n';

/**
 * Base application error carrying a stable domain error code and HTTP status.
 * Mapped uniformly by withApi() so routes never leak raw stack traces or internals.
 */
export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;
  public readonly isOperational: boolean;

  constructor(
    message: string,
    code: ErrorCode = ERROR_CODES.INTERNAL_ERROR,
    statusCode: number = HTTP_STATUS.INTERNAL_SERVER_ERROR,
    details?: Record<string, unknown>,
    isOperational = true,
  ) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = isOperational;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class ValidationError extends AppError {
  constructor(
    message = getLocalizedErrorMessage(ERROR_CODES.VALIDATION_ERROR),
    details?: Record<string, unknown>,
  ) {
    super(message, ERROR_CODES.VALIDATION_ERROR, HTTP_STATUS.BAD_REQUEST, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = getLocalizedErrorMessage(ERROR_CODES.UNAUTHORIZED)) {
    super(message, ERROR_CODES.UNAUTHORIZED, HTTP_STATUS.UNAUTHORIZED);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = getLocalizedErrorMessage(ERROR_CODES.FORBIDDEN)) {
    super(message, ERROR_CODES.FORBIDDEN, HTTP_STATUS.FORBIDDEN);
  }
}

export class NotFoundError extends AppError {
  constructor(resource = 'Resource') {
    super(`${resource} not found`, ERROR_CODES.NOT_FOUND, HTTP_STATUS.NOT_FOUND);
  }
}

export class ConflictError extends AppError {
  constructor(
    message = getLocalizedErrorMessage(ERROR_CODES.CONFLICT),
    details?: Record<string, unknown>,
  ) {
    super(message, ERROR_CODES.CONFLICT, HTTP_STATUS.CONFLICT, details);
  }
}

export class RateLimitError extends AppError {
  constructor(retryAfterSeconds?: number) {
    super(
      getLocalizedErrorMessage(ERROR_CODES.RATE_LIMITED),
      ERROR_CODES.RATE_LIMITED,
      HTTP_STATUS.TOO_MANY_REQUESTS,
      retryAfterSeconds ? { retryAfterSeconds } : undefined,
    );
  }
}

export class ExternalServiceError extends AppError {
  constructor(serviceName: string, message?: string) {
    super(
      message ?? `${serviceName} is temporarily unavailable`,
      ERROR_CODES.EXTERNAL_SERVICE_ERROR,
      HTTP_STATUS.BAD_GATEWAY,
      { service: serviceName },
    );
  }
}

/**
 * Normalizes any thrown value (AppError, ZodError, Mongo duplicate key, or unknown)
 * into a safe AppError suitable for API serialization.
 */
export function normalizeError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of error.issues) {
      const path = issue.path.join('.') || 'root';
      if (!fieldErrors[path]) {
        fieldErrors[path] = [];
      }
      fieldErrors[path].push(issue.message);
    }
    return new ValidationError('Request validation failed', { fields: fieldErrors });
  }

  if (typeof error === 'object' && error !== null) {
    const errRecord = error as {
      code?: unknown;
      name?: unknown;
      path?: unknown;
      errors?: Record<string, { message?: unknown }>;
    };
    if (errRecord.code === 11000) {
      return new ConflictError('A record with this unique value already exists');
    }
    if (errRecord.name === 'CastError') {
      const field = typeof errRecord.path === 'string' && errRecord.path ? errRecord.path : 'id';
      return new ValidationError(`Invalid ${field} format`, { field });
    }
    if (errRecord.name === 'ValidationError' && errRecord.errors) {
      const fields: Record<string, string[]> = {};
      for (const [key, detail] of Object.entries(errRecord.errors)) {
        const msg = typeof detail?.message === 'string' ? detail.message : 'Invalid value';
        fields[key] = [msg];
      }
      return new ValidationError('Validation failed', { fields });
    }
  }

  return new AppError(
    getLocalizedErrorMessage(ERROR_CODES.INTERNAL_ERROR),
    ERROR_CODES.INTERNAL_ERROR,
    HTTP_STATUS.INTERNAL_SERVER_ERROR,
    undefined,
    false,
  );
}
