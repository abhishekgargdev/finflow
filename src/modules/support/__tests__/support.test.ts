import { describe, expect, it } from 'bun:test';
import {
  filterAndRankHelpArticles,
  parseChangelogMarkdown,
  parseHelpMarkdown,
  resolveFeedbackRecipientEmail,
  shouldOpenWhatsNew,
  validateFeedbackScreenshot,
} from '../calculations';
import { buildFeedbackOwnerEmailTemplate } from '../emails';

describe('support calculations', () => {
  it('parses frontmatter and markdown body from help articles', () => {
    const raw = `---
slug: security-2fa-sessions
title: Two-Factor Authentication (2FA)
category: security
summary: Protect your account with TOTP and session controls.
keywords: 2fa, totp, sessions
updatedAt: 2026-12-15
readMinutes: 5
related: security-trash-activity-log, ai-privacy-disclaimers
---

# Two-Factor Authentication (2FA)

Scan the QR code in your authenticator app.`;

    const parsed = parseHelpMarkdown(raw, 'fallback-slug');
    expect(parsed.slug).toBe('security-2fa-sessions');
    expect(parsed.title).toBe('Two-Factor Authentication (2FA)');
    expect(parsed.category).toBe('security');
    expect(parsed.keywords).toEqual(['2fa', 'totp', 'sessions']);
    expect(parsed.readMinutes).toBe(5);
    expect(parsed.relatedSlugs).toEqual(['security-trash-activity-log', 'ai-privacy-disclaimers']);
    expect(parsed.content).toContain('Scan the QR code');
  });

  it('filters by category and ranks title matches ahead of body matches', () => {
    const articles = [
      {
        slug: 'a1',
        title: 'Managing Accounts',
        category: 'accounts' as const,
        summary: 'Bank balances and xirr references.',
        keywords: ['accounts'],
        content: 'Body mentions xirr once.',
      },
      {
        slug: 'a2',
        title: 'Tracking Holdings & XIRR Returns',
        category: 'investments' as const,
        summary: 'Annualized XIRR math for portfolios.',
        keywords: ['investments', 'xirr'],
        content: 'Detailed XIRR explanation.',
      },
    ];

    const ranked = filterAndRankHelpArticles(articles, { q: 'xirr' });
    expect(ranked.map((item) => item.slug)).toEqual(['a2', 'a1']);

    const categoryOnly = filterAndRankHelpArticles(articles, { category: 'accounts' });
    expect(categoryOnly.map((item) => item.slug)).toEqual(['a1']);
  });

  it('parses Keep-a-Changelog releases into What\'s New highlights', () => {
    const changelog = `# Changelog

## [1.8.0] - 2026-12-15

### Added
- **In-App Help Center (\`/help\`)**: Searchable Markdown guides with helpfulness voting.
- **Feedback Widget**: Submit bugs, ideas, or questions with screenshots.

## [1.7.0] - 2026-12-15

### Added
- **Global Search**: Press Ctrl+K to search records.
`;

    const releases = parseChangelogMarkdown(changelog, 2);
    expect(releases).toHaveLength(2);
    expect(releases[0].version).toBe('1.8.0');
    expect(releases[0].date).toBe('2026-12-15');
    expect(releases[0].highlights[0].title).toBe('In-App Help Center (/help)');
    expect(releases[0].highlights[0].description).toContain('helpfulness voting');
    expect(releases[1].version).toBe('1.7.0');
  });

  it('validates screenshot magic bytes and rejects spoofed or oversized files', () => {
    const validPng = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48,
    ]);
    const validated = validateFeedbackScreenshot({
      fileName: '../evil/screen shot.png',
      mimeType: 'image/png',
      bytes: validPng,
    });
    expect(validated.verifiedMime).toBe('image/png');
    expect(validated.safeName).not.toContain('/');
    expect(validated.safeName).toContain('screen_shot.png');

    // Spoofed SVG masquerading as PNG
    const fakeSvg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect(() =>
      validateFeedbackScreenshot({
        fileName: 'xss.png',
        mimeType: 'image/png',
        bytes: fakeSvg,
      }),
    ).toThrow(/signature|valid PNG/i);

    // Oversized (> 2 MB)
    const oversized = new Uint8Array(2 * 1024 * 1024 + 16);
    oversized.set(validPng, 0);
    expect(() =>
      validateFeedbackScreenshot({
        fileName: 'huge.png',
        mimeType: 'image/png',
        bytes: oversized,
      }),
    ).toThrow(/2 MB/i);
  });

  it('gates What\'s New modal strictly once per version', () => {
    expect(shouldOpenWhatsNew('1.8.0', null)).toBe(true);
    expect(shouldOpenWhatsNew('1.8.0', '1.7.0')).toBe(true);
    expect(shouldOpenWhatsNew('1.8.0', '1.8.0')).toBe(false);
    expect(shouldOpenWhatsNew('1.8.0', 'v1.8.0')).toBe(false);
  });

  it('resolves owner feedback recipient email with proper fallback order', () => {
    expect(
      resolveFeedbackRecipientEmail({
        CONTACT_OWNER_EMAIL: 'owner@finflow.app',
        SMTP_USER: 'smtp@finflow.app',
        EMAIL_FROM: 'FinFlow <no-reply@finflow.app>',
      }),
    ).toBe('owner@finflow.app');

    expect(
      resolveFeedbackRecipientEmail({
        EMAIL_FROM: 'FinFlow <support@finflow.app>',
      }),
    ).toBe('support@finflow.app');
  });

  it('HTML-escapes untrusted feedback text in owner email templates', () => {
    const email = buildFeedbackOwnerEmailTemplate({
      feedbackId: 'fb_123',
      type: 'bug',
      message: '<script>alert("xss")</script> broken chart',
      userName: 'Asha <Admin>',
      userEmail: 'asha@example.com',
      currentPage: '/reports',
      appVersion: '1.8.0',
      screenshotName: 'shot.png',
      appUrl: 'https://finflow.example.com',
    });

    expect(email.html).not.toContain('<script>');
    expect(email.html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    expect(email.subject).toContain('[FinFlow Bug]');
  });
});
