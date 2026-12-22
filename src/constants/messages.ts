import { ERROR_CODES, type ErrorCode } from '@/constants/errors';

export const MESSAGE_CATALOG = {
  // Errors
  'error.VALIDATION_ERROR': 'Please review the highlighted fields and try again.',
  'error.UNAUTHORIZED': 'Please sign in to continue.',
  'error.FORBIDDEN': 'You do not have permission to perform this action.',
  'error.NOT_FOUND': 'The requested record could not be found.',
  'error.CONFLICT': 'This record changed in another session. Refresh and retry.',
  'error.RATE_LIMITED': 'Too many requests. Please wait a moment and try again.',
  'error.CSRF_REJECTED': 'Security verification failed for this cross-origin request.',
  'error.EXTERNAL_SERVICE_ERROR': 'An external financial data provider is temporarily unavailable.',
  'error.DATABASE_ERROR': 'Unable to complete database operation right now.',
  'error.SERVICE_UNAVAILABLE': 'The service is temporarily unavailable. Please try again shortly.',
  'error.INTERNAL_ERROR': 'An unexpected error occurred. Our team has been notified.',

  // Workspaces & Tenancy
  'workspace.created': 'Personal workspace created.',
  'workspace.updated': 'Workspace settings saved.',
  'workspace.fxRecalcQueued': 'Base currency updated. Balance recalculation queued.',

  // Jobs
  'job.queued': 'Background job queued and tracking progress.',
  'job.locked': 'Job is already running in another worker.',

  // Common UI
  'common.loading': 'Loading...',
  'common.empty': 'Nothing to show here yet.',
  'common.retry': 'Retry',
  'common.save': 'Save changes',
  'common.cancel': 'Cancel',
} as const;

export type MessageKey = keyof typeof MESSAGE_CATALOG;

export const ERROR_CODE_TO_MESSAGE_KEY: Record<ErrorCode, MessageKey> = {
  [ERROR_CODES.VALIDATION_ERROR]: 'error.VALIDATION_ERROR',
  [ERROR_CODES.UNAUTHORIZED]: 'error.UNAUTHORIZED',
  [ERROR_CODES.FORBIDDEN]: 'error.FORBIDDEN',
  [ERROR_CODES.NOT_FOUND]: 'error.NOT_FOUND',
  [ERROR_CODES.CONFLICT]: 'error.CONFLICT',
  [ERROR_CODES.RATE_LIMITED]: 'error.RATE_LIMITED',
  [ERROR_CODES.CSRF_REJECTED]: 'error.CSRF_REJECTED',
  [ERROR_CODES.EXTERNAL_SERVICE_ERROR]: 'error.EXTERNAL_SERVICE_ERROR',
  [ERROR_CODES.DATABASE_ERROR]: 'error.DATABASE_ERROR',
  [ERROR_CODES.SERVICE_UNAVAILABLE]: 'error.SERVICE_UNAVAILABLE',
  [ERROR_CODES.INTERNAL_ERROR]: 'error.INTERNAL_ERROR',
};
