import type { ErrorCode } from '@/constants/errors';
import {
  ERROR_CODE_TO_MESSAGE_KEY,
  MESSAGE_CATALOG,
  type MessageKey,
} from '@/constants/messages';

export type SupportedLocale = 'en';

const LOCALE_TABLES: Record<SupportedLocale, Readonly<Record<MessageKey, string>>> = {
  en: MESSAGE_CATALOG,
};

/**
 * Formats an interpolated template string using `{key}` placeholders.
 */
export function formatMessage(
  template: string,
  params: Record<string, string | number> = {},
): string {
  return template.replace(/\{(\w+)\}/g, (_match, key: string) =>
    key in params ? String(params[key]) : `{${key}}`,
  );
}

/**
 * Translates a typed message key for the requested locale with `{param}` interpolation.
 */
export function t(
  key: MessageKey,
  params: Record<string, string | number> = {},
  locale: SupportedLocale = 'en',
): string {
  const table = LOCALE_TABLES[locale] ?? LOCALE_TABLES.en;
  const template = table[key] ?? MESSAGE_CATALOG[key] ?? key;
  return formatMessage(template, params);
}

/**
 * Resolves a localized user-facing fallback message for any domain ErrorCode.
 */
export function getLocalizedErrorMessage(
  code: ErrorCode,
  locale: SupportedLocale = 'en',
): string {
  const key = ERROR_CODE_TO_MESSAGE_KEY[code] ?? 'error.INTERNAL_ERROR';
  return t(key, {}, locale);
}
