/**
 * Input sanitization, NoSQL operator defense, safe URL validation,
 * and secret-pattern scrubbing helpers.
 */

const CONTROL_CHAR_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const DANGEROUS_TAG_BLOCK_REGEX = /<(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1>/gi;
const HTML_TAG_REGEX = /<\/?[a-z][^>]*>/gi;

const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const SECRET_STRING_PATTERNS: ReadonlyArray<{ pattern: RegExp; replacement: string }> = [
  { pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]{12,}/gi, replacement: 'Bearer [REDACTED]' },
  { pattern: /\bAIza[0-9A-Za-z_-]{20,}\b/g, replacement: '[REDACTED_GEMINI_KEY]' },
  { pattern: /\b(?:sk|xai|nvapi|ghp)_[0-9A-Za-z_-]{12,}\b/g, replacement: '[REDACTED_API_KEY]' },
  { pattern: /\b(?:sk|xai|nvapi)-[0-9A-Za-z_-]{12,}\b/g, replacement: '[REDACTED_API_KEY]' },
  {
    pattern: /(mongodb(?:\+srv)?:\/\/)([^:\s/@]+):([^@\s/]+)@/gi,
    replacement: '$1[REDACTED]:[REDACTED]@',
  },
];

/**
 * Strips NUL bytes and ASCII control characters while preserving tabs and newlines.
 */
export function stripControlChars(input: string): string {
  return input.replace(CONTROL_CHAR_REGEX, '');
}

/**
 * Removes dangerous HTML/script tags and control characters from plain-text user input.
 */
export function sanitizePlainText(input: string): string {
  return stripControlChars(
    input.replace(DANGEROUS_TAG_BLOCK_REGEX, '').replace(HTML_TAG_REGEX, ''),
  ).trim();
}

/**
 * Recursively inspects parsed JSON objects for MongoDB operator keys (`$...`),
 * dot-notation path keys, or prototype pollution keys (`__proto__`, `constructor`, `prototype`).
 */
export function hasUnsafeMongoOperatorKey(value: unknown, depth = 0): boolean {
  if (depth > 12 || value === null || value === undefined || typeof value !== 'object') {
    return false;
  }

  if (Array.isArray(value)) {
    return value.some((item) => hasUnsafeMongoOperatorKey(item, depth + 1));
  }

  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (key.startsWith('$') || key.includes('.') || FORBIDDEN_OBJECT_KEYS.has(key)) {
      return true;
    }
    if (hasUnsafeMongoOperatorKey(nested, depth + 1)) {
      return true;
    }
  }

  return false;
}

/**
 * Validates that a URL uses only http or https schemes (blocks javascript:, data:, vbscript:).
 */
export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Scrubs accidental credential literals (API keys, Bearer tokens, MongoDB URIs) from log strings.
 */
export function scrubSecretStrings(input: string): string {
  let output = input;
  for (const { pattern, replacement } of SECRET_STRING_PATTERNS) {
    output = output.replace(pattern, replacement);
  }
  return output;
}
