import { HELP_CATEGORIES, SUPPORT_LIMITS, type HelpCategory } from '@/constants/support';
import { ValidationError } from '@/lib/errors';
import { detectImageMimeFromBytes } from '@/lib/image-bytes';
import type { WhatsNewHighlightDTO, WhatsNewReleaseDTO } from './schema';

export interface ParsedHelpArticle {
  slug: string;
  title: string;
  category: HelpCategory;
  summary: string;
  keywords: string[];
  updatedAt: string;
  readMinutes: number;
  relatedSlugs: string[];
  content: string;
}

const VALID_CATEGORY_SET = new Set<string>(HELP_CATEGORIES);

function parseCommaList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

/**
 * Parses YAML-style frontmatter from a help Markdown document into structured metadata + body.
 */
export function parseHelpMarkdown(raw: string, fallbackSlug: string): ParsedHelpArticle {
  const normalized = raw.replace(/\r\n/g, '\n');
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(normalized);

  const meta: Record<string, string> = {};
  let body = normalized.trim();

  if (match) {
    const headerLines = match[1].split('\n');
    for (const line of headerLines) {
      const idx = line.indexOf(':');
      if (idx === -1) continue;
      const key = line.slice(0, idx).trim();
      const value = line
        .slice(idx + 1)
        .trim()
        .replace(/^["']|["']$/g, '');
      if (key) {
        meta[key] = value;
      }
    }
    body = match[2].trim();
  }

  const rawCategory = (meta.category ?? 'getting-started').toLowerCase();
  const category: HelpCategory = VALID_CATEGORY_SET.has(rawCategory)
    ? (rawCategory as HelpCategory)
    : 'getting-started';

  const parsedMinutes = Number.parseInt(meta.readMinutes ?? '3', 10);
  const readMinutes =
    Number.isFinite(parsedMinutes) && parsedMinutes >= 1 && parsedMinutes <= 30 ? parsedMinutes : 3;

  const fallbackHeading = /^#\s+(.+)$/m.exec(body)?.[1]?.trim() ?? fallbackSlug;

  return {
    slug: (meta.slug || fallbackSlug).toLowerCase().replace(/[^a-z0-9-]/g, ''),
    title: meta.title || fallbackHeading,
    category,
    summary: meta.summary || 'FinFlow help guide.',
    keywords: parseCommaList(meta.keywords).map((k) => k.toLowerCase()),
    updatedAt: meta.updatedAt || '2026-12-15',
    readMinutes,
    relatedSlugs: parseCommaList(meta.related).map((s) => s.toLowerCase()),
    content: body,
  };
}

/**
 * Filters help articles by optional category and ranks full-text search matches deterministically.
 */
export function filterAndRankHelpArticles<
  T extends {
    title: string;
    category: HelpCategory;
    summary: string;
    keywords: readonly string[];
    content: string;
  },
>(articles: readonly T[], options: { q?: string; category?: HelpCategory }): T[] {
  const categoryFiltered = options.category
    ? articles.filter((article) => article.category === options.category)
    : [...articles];

  const query = options.q?.trim().toLowerCase() ?? '';
  if (!query) {
    return categoryFiltered;
  }

  const tokens = query.split(/\s+/).filter((t) => t.length > 0);
  if (tokens.length === 0) {
    return categoryFiltered;
  }

  const scored: Array<{ article: T; score: number }> = [];

  for (const article of categoryFiltered) {
    const titleLower = article.title.toLowerCase();
    const summaryLower = article.summary.toLowerCase();
    const keywordsLower = article.keywords.join(' ').toLowerCase();
    const contentLower = article.content.toLowerCase();

    let totalScore = 0;
    let allTokensMatched = true;

    for (const token of tokens) {
      let tokenScore = 0;
      if (titleLower.includes(token)) tokenScore += 10;
      if (keywordsLower.includes(token)) tokenScore += 7;
      if (summaryLower.includes(token)) tokenScore += 4;
      if (contentLower.includes(token)) tokenScore += 1;

      if (tokenScore === 0) {
        allTokensMatched = false;
        break;
      }
      totalScore += tokenScore;
    }

    if (allTokensMatched) {
      if (titleLower.includes(query)) totalScore += 12;
      scored.push({ article, score: totalScore });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.article.title.localeCompare(b.article.title));
  return scored.map((entry) => entry.article);
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();
}

/**
 * Parses Keep-a-Changelog style CHANGELOG.md releases into structured items for What's New.
 */
export function parseChangelogMarkdown(
  raw: string,
  maxReleases: number = SUPPORT_LIMITS.MAX_WHATS_NEW_RELEASES,
): WhatsNewReleaseDTO[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const releases: WhatsNewReleaseDTO[] = [];

  let currentRelease: WhatsNewReleaseDTO | null = null;
  let currentSection = 'Added';

  for (const line of lines) {
    const versionMatch = /^##\s+\[([^\]]+)\]\s*-\s*([0-9]{4}-[0-9]{2}-[0-9]{2})/.exec(line.trim());
    if (versionMatch) {
      if (currentRelease) {
        releases.push(currentRelease);
        if (releases.length >= maxReleases) {
          currentRelease = null;
          break;
        }
      }
      currentRelease = {
        version: versionMatch[1].trim(),
        date: versionMatch[2].trim(),
        highlights: [],
      };
      currentSection = 'Added';
      continue;
    }

    if (!currentRelease) continue;

    const sectionMatch = /^###\s+(.+)$/.exec(line.trim());
    if (sectionMatch) {
      currentSection = sectionMatch[1].trim();
      continue;
    }

    const bulletMatch = /^-\s+(.+)$/.exec(line.trim());
    if (bulletMatch) {
      const rawBullet = bulletMatch[1].trim();
      const boldSplit = /^\*\*([^*]+)\*\*\s*:\s*(.+)$/.exec(rawBullet);
      let highlight: WhatsNewHighlightDTO;

      if (boldSplit) {
        highlight = {
          title: stripInlineMarkdown(boldSplit[1]),
          description: stripInlineMarkdown(boldSplit[2]),
          section: currentSection,
        };
      } else {
        const cleaned = stripInlineMarkdown(rawBullet);
        const colonIdx = cleaned.indexOf(':');
        if (colonIdx > 3 && colonIdx < 80) {
          highlight = {
            title: cleaned.slice(0, colonIdx).trim(),
            description: cleaned.slice(colonIdx + 1).trim(),
            section: currentSection,
          };
        } else {
          highlight = {
            title: currentSection,
            description: cleaned,
            section: currentSection,
          };
        }
      }

      currentRelease.highlights.push(highlight);
    }
  }

  if (currentRelease && releases.length < maxReleases) {
    releases.push(currentRelease);
  }

  return releases;
}

export type FeedbackScreenshotMimeType =
  (typeof SUPPORT_LIMITS.ALLOWED_SCREENSHOT_MIME_TYPES)[number];

/**
 * Validates optional feedback screenshot size, MIME allowlist, and actual binary header magic bytes.
 */
export function validateFeedbackScreenshot(input: {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
}): {
  safeName: string;
  verifiedMime: FeedbackScreenshotMimeType;
  sizeBytes: number;
} {
  const sizeBytes = input.bytes.byteLength;
  if (sizeBytes <= 0) {
    throw new ValidationError('Screenshot file is empty');
  }

  if (sizeBytes > SUPPORT_LIMITS.MAX_SCREENSHOT_BYTES) {
    const maxMb = (SUPPORT_LIMITS.MAX_SCREENSHOT_BYTES / (1024 * 1024)).toFixed(0);
    throw new ValidationError(`Screenshot must be ${maxMb} MB or smaller`);
  }

  const allowed = new Set<string>(SUPPORT_LIMITS.ALLOWED_SCREENSHOT_MIME_TYPES);
  if (!allowed.has(input.mimeType)) {
    throw new ValidationError('Only PNG, JPEG, and WebP screenshots are supported');
  }

  const detected = detectImageMimeFromBytes(input.bytes);
  if (!detected || detected === 'application/pdf' || detected !== input.mimeType) {
    throw new ValidationError(
      'Screenshot file contents do not match a valid PNG, JPEG, or WebP image',
    );
  }

  const sanitized = input.fileName
    .replace(/[/\\]/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 100);

  return {
    safeName: sanitized.length > 0 ? sanitized : 'feedback-screenshot.png',
    verifiedMime: detected,
    sizeBytes,
  };
}

/**
 * Determines whether the What's New modal should auto-open for the current release version.
 */
export function shouldOpenWhatsNew(currentVersion: string, seenVersion: string | null): boolean {
  const current = currentVersion.trim().replace(/^v/i, '');
  if (!current) return false;
  if (!seenVersion) return true;
  const seen = seenVersion.trim().replace(/^v/i, '');
  return current !== seen;
}

/**
 * Resolves the owner inbox email address for incoming in-app feedback notifications.
 */
export function resolveFeedbackRecipientEmail(config: {
  CONTACT_OWNER_EMAIL?: string;
  SMTP_USER?: string;
  EMAIL_FROM?: string;
}): string | null {
  if (config.CONTACT_OWNER_EMAIL?.trim()) {
    return config.CONTACT_OWNER_EMAIL.trim();
  }
  if (config.SMTP_USER?.trim() && config.SMTP_USER.includes('@')) {
    return config.SMTP_USER.trim();
  }
  if (config.EMAIL_FROM) {
    const angleMatch = /<([^>\s]+@[^>\s]+)>/.exec(config.EMAIL_FROM);
    if (angleMatch?.[1]) return angleMatch[1].trim();
    if (config.EMAIL_FROM.includes('@')) return config.EMAIL_FROM.trim();
  }
  return null;
}
