import { describe, expect, it } from 'bun:test';
import { buildOfflineQueueItem } from '@/lib/offline-queue';
import {
  hasUnsafeMongoOperatorKey,
  isSafeHttpUrl,
  sanitizePlainText,
  scrubSecretStrings,
  stripControlChars,
} from '@/lib/sanitize';

describe('Security Sanitization & NoSQL Guard (src/lib/sanitize.ts)', () => {
  it('strips control characters and dangerous HTML/script tags', () => {
    expect(stripControlChars('Hello\u0000World\u0007\nLine 2')).toBe('HelloWorld\nLine 2');
    expect(sanitizePlainText('<script>alert(1)</script>Groceries <b>Store</b>')).toBe(
      'Groceries Store',
    );
    expect(sanitizePlainText('<iframe src="https://evil.test"></iframe>Rent')).toBe('Rent');
  });

  it('detects MongoDB operator keys and prototype pollution keys recursively', () => {
    expect(hasUnsafeMongoOperatorKey({ amount: 500, merchant: 'Swiggy' })).toBe(false);
    expect(hasUnsafeMongoOperatorKey({ email: { $gt: '' } })).toBe(true);
    expect(hasUnsafeMongoOperatorKey({ nested: [{ 'a.b': 1 }] })).toBe(true);
    expect(hasUnsafeMongoOperatorKey({ ['__proto__']: { admin: true } })).toBe(true);
    expect(hasUnsafeMongoOperatorKey(JSON.parse('{"__proto__":{"admin":true}}'))).toBe(true);
    expect(hasUnsafeMongoOperatorKey({ constructor: { prototype: {} } })).toBe(true);
  });

  it('validates safe http/https URLs and rejects javascript/data schemes', () => {
    expect(isSafeHttpUrl('https://finflow.app/receipt.png')).toBe(true);
    expect(isSafeHttpUrl('http://localhost:3000/test')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeHttpUrl('not-a-url')).toBe(false);
  });

  it('scrubs API keys, Bearer tokens, and MongoDB credentials from strings', () => {
    const raw =
      'Failed connecting to mongodb+srv://admin:SuperSecretPass@cluster0.mongodb.net with Bearer eyJhbGciOiJIUzI1NiJ9.abc1234567890 and AIzaSyDummyKey1234567890123456';
    const scrubbed = scrubSecretStrings(raw);
    expect(scrubbed).not.toContain('SuperSecretPass');
    expect(scrubbed).not.toContain('eyJhbGciOiJIUzI1NiJ9');
    expect(scrubbed).not.toContain('AIzaSyDummyKey');
    expect(scrubbed).toContain('[REDACTED]');
  });
});

describe('Offline Queue Record Builder (src/lib/offline-queue.ts)', () => {
  it('constructs a normalized pending expense queue item in integer minor units', () => {
    const item = buildOfflineQueueItem({
      id: 'offline-1',
      kind: 'expense',
      displayTitle: '  Blue Tokai Coffee  ',
      amountMinor: 34500,
      currency: 'INR',
      payload: {
        accountId: '507f1f77bcf86cd799439011',
        categoryId: '507f1f77bcf86cd799439012',
        amount: 34500,
        currency: 'INR',
        date: '2026-12-14T08:00:00.000Z',
        merchant: 'Blue Tokai Coffee',
        notes: 'Morning pour-over',
        paymentMethod: 'upi',
        tags: [],
      },
    });

    expect(item.id).toBe('offline-1');
    expect(item.kind).toBe('expense');
    expect(item.displayTitle).toBe('Blue Tokai Coffee');
    expect(item.amountMinor).toBe(34500);
    expect(item.status).toBe('pending');
    expect(item.attempts).toBe(0);
    expect(Number.isNaN(Date.parse(item.createdAt))).toBe(false);
  });
});
