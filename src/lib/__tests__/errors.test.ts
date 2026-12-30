import { describe, expect, it } from 'vitest';
import { ERROR_CODES, HTTP_STATUS } from '@/constants/errors';
import { normalizeError } from '@/lib/errors';

describe('normalizeError Mongoose handling', () => {
  it('maps Mongoose CastError to 400 ValidationError instead of 500', () => {
    const err = Object.assign(new Error('Cast to ObjectId failed'), {
      name: 'CastError',
      path: '_id',
      value: 'not-an-id',
    });

    const normalized = normalizeError(err);
    expect(normalized.statusCode).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(normalized.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    expect(normalized.message).toBe('Invalid _id format');
  });

  it('maps Mongoose ValidationError to 400 ValidationError with field details', () => {
    const err = Object.assign(new Error('Validation failed'), {
      name: 'ValidationError',
      errors: {
        amount: { message: 'Amount must be positive' },
      },
    });

    const normalized = normalizeError(err);
    expect(normalized.statusCode).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(normalized.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    expect(normalized.details).toEqual({
      fields: { amount: ['Amount must be positive'] },
    });
  });

  it('maps MongoDB duplicate key code 11000 to 409 ConflictError', () => {
    const normalized = normalizeError({ code: 11000 });
    expect(normalized.statusCode).toBe(HTTP_STATUS.CONFLICT);
    expect(normalized.code).toBe(ERROR_CODES.CONFLICT);
  });
});
