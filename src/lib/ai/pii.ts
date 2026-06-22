import type { AiChatMessage } from './types';

/**
 * Strips sensitive PII (emails, UPI handles, PAN/tax identifiers, phone/card/account
 * numbers, and bearer/JWT tokens) before sending any payload to an external AI provider.
 */
export function stripPiiForAi(raw: string): string {
  return raw
    .replace(/\bBearer\s+[A-Za-z0-9._-]{16,}\b/gi, '[REDACTED_TOKEN]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[REDACTED_TOKEN]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED_EMAIL]')
    .replace(/\b[a-z0-9._-]{2,}@[a-z]{2,}\b/gi, '[REDACTED_UPI]')
    .replace(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/g, '[REDACTED_ID]')
    .replace(/\b(?:\+?\d[\d\s-]{8,18}\d)\b/g, (match) => {
      const digitsOnly = match.replace(/\D/g, '');
      // Preserve short monetary figures (<= 7 digits) while redacting phone/card/account numbers.
      return digitsOnly.length >= 10 ? '[REDACTED_NUMBER]' : match;
    })
    .trim();
}

/**
 * Sanitizes chat conversation messages to ensure no PII leaks across multi-turn history.
 */
export function sanitizeMessagesForAi(messages: readonly AiChatMessage[]): AiChatMessage[] {
  return messages.map((msg) => ({
    role: msg.role,
    content: stripPiiForAi(msg.content),
  }));
}

/**
 * Recursively strips PII from string values inside plain JSON payloads before serialization.
 */
export function sanitizeJsonForAi<T>(value: T): T {
  if (typeof value === 'string') {
    return stripPiiForAi(value) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeJsonForAi(item)) as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (
        /^(email|phone|password|token|secret|accountNumber|cardNumber|upiId|pan)$/i.test(key)
      ) {
        continue;
      }
      out[key] = sanitizeJsonForAi(entry);
    }
    return out as T;
  }
  return value;
}

/**
 * Extracts raw JSON from a model response, handling optional markdown code fences.
 */
export function extractJsonString(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const firstBracket = trimmed.indexOf('[');
  const start =
    firstBrace === -1
      ? firstBracket
      : firstBracket === -1
        ? firstBrace
        : Math.min(firstBrace, firstBracket);
  if (start > 0) {
    return trimmed.slice(start);
  }
  return trimmed;
}
