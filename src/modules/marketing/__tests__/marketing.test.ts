import { describe, expect, it } from 'bun:test';
import {
  calculateReadingTimeMinutes,
  getAllBlogPosts,
  getAllChangelogEntries,
  getBlogPostBySlug,
  getChangelogEntryBySlug,
} from '@/content/publications';
import { buildFaqJsonLd, buildPageMetadata, serializeJsonLd } from '@/lib/seo';
import {
  contactMessageSchema,
  newsletterSubscribeSchema,
  newsletterTokenQuerySchema,
} from '@/modules/marketing/schema';

describe('Marketing schemas', () => {
  it('validates a well-formed contact message and normalizes email', () => {
    const parsed = contactMessageSchema.parse({
      name: '  Aarav Mehta  ',
      email: 'Aarav@Example.COM ',
      subject: 'Question about Google Sheets sync',
      message: 'Hi team, can I schedule automatic daily syncs for my portfolio and budgets?',
    });
    expect(parsed.name).toBe('Aarav Mehta');
    expect(parsed.email).toBe('aarav@example.com');
    expect(parsed.website).toBe('');
  });

  it('rejects short contact messages and invalid emails', () => {
    const result = contactMessageSchema.safeParse({
      name: 'A',
      email: 'not-an-email',
      subject: 'Hi',
      message: 'Too short',
    });
    expect(result.success).toBe(false);
  });

  it('accepts newsletter subscribe payload with default source and honeypot', () => {
    const parsed = newsletterSubscribeSchema.parse({
      email: 'Reader@FinFlow.app',
    });
    expect(parsed.email).toBe('reader@finflow.app');
    expect(parsed.source).toBe('footer');
    expect(parsed.website).toBe('');
  });

  it('rejects overly short newsletter confirmation tokens', () => {
    expect(newsletterTokenQuerySchema.safeParse({ token: 'short' }).success).toBe(false);
    expect(
      newsletterTokenQuerySchema.safeParse({ token: 'a1b2c3d4e5f6g7h8i9j0' }).success,
    ).toBe(true);
  });
});

describe('Publications loader & reading time', () => {
  it('calculates reading time with a 1-minute floor', () => {
    expect(calculateReadingTimeMinutes('Short intro text.')).toBe(1);
    const longBody = Array.from({ length: 450 }, () => 'finance').join(' ');
    expect(calculateReadingTimeMinutes(longBody)).toBe(3);
  });

  it('loads blog posts and changelog entries sorted newest first', () => {
    const posts = getAllBlogPosts();
    expect(posts.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < posts.length; i += 1) {
      expect(posts[i - 1].publishedAt >= posts[i].publishedAt).toBe(true);
    }

    const entries = getAllChangelogEntries();
    expect(entries.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < entries.length; i += 1) {
      expect(entries[i - 1].releasedAt >= entries[i].releasedAt).toBe(true);
    }
  });

  it('blocks path traversal slugs safely', () => {
    expect(getBlogPostBySlug('../package')).toBeNull();
    expect(getBlogPostBySlug('../../.env')).toBeNull();
    expect(getChangelogEntryBySlug('../README')).toBeNull();
  });
});

describe('SEO helpers', () => {
  it('escapes closing script tags inside JSON-LD output', () => {
    const serialized = serializeJsonLd({
      '@type': 'Organization',
      name: 'FinFlow </script><script>alert(1)</script>',
    });
    expect(serialized).not.toContain('</script>');
    expect(serialized).toContain('\\u003c/script>');
  });

  it('builds canonical metadata with dynamic OG image URL and FAQ JSON-LD', () => {
    const meta = buildPageMetadata({
      title: 'Features',
      description: 'Every personal finance workspace in one PWA.',
      path: '/features',
      ogSection: 'Features',
    });
    expect(meta.alternates?.canonical).toContain('/features');
    const faqJsonLd = buildFaqJsonLd([
      { question: 'Is FinFlow free?', answer: 'Yes, the core plan is free.' },
    ]);
    expect(faqJsonLd['@type']).toBe('FAQPage');
  });
});
