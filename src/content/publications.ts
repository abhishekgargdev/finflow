import fs from 'node:fs';
import path from 'node:path';

export interface BlogPost {
  slug: string;
  title: string;
  excerpt: string;
  publishedAt: string;
  author: string;
  tags: readonly string[];
  readingTimeMinutes: number;
  coverPublicId: string | null;
  ogPublicId: string | null;
  content: string;
}

export interface ChangelogEntry {
  slug: string;
  version: string;
  title: string;
  releasedAt: string;
  category: string;
  summary: string;
  content: string;
}

const BLOG_DIR = path.resolve(process.cwd(), 'src/content/blog');
const CHANGELOG_DIR = path.resolve(process.cwd(), 'src/content/changelog');
const SAFE_SLUG_PATTERN = /^[a-z0-9-]+$/;

function parseFrontmatter(raw: string): { meta: Record<string, string>; body: string } {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { meta: {}, body: raw.trim() };
  }
  const meta: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = line.slice(0, colonIdx).trim();
    const value = line.slice(colonIdx + 1).trim();
    if (key) meta[key] = value;
  }
  return { meta, body: match[2].trim() };
}

/**
 * Estimates reading time in minutes at ~210 words per minute (minimum 1 minute).
 */
export function calculateReadingTimeMinutes(markdown: string): number {
  const words = markdown
    .replace(/[#>*`_\-\[\]()]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 210));
}

function listMarkdownFiles(baseDir: string): string[] {
  if (!fs.existsSync(baseDir)) return [];
  return fs
    .readdirSync(baseDir)
    .filter((file) => file.endsWith('.md') || file.endsWith('.mdx'))
    .sort();
}

function readMarkdownBySlug(baseDir: string, slug: string): string | null {
  if (!SAFE_SLUG_PATTERN.test(slug)) return null;
  for (const ext of ['.md', '.mdx']) {
    const candidate = path.resolve(baseDir, `${slug}${ext}`);
    if (!candidate.startsWith(`${baseDir}${path.sep}`)) {
      return null;
    }
    if (fs.existsSync(candidate)) {
      return fs.readFileSync(candidate, 'utf8');
    }
  }
  return null;
}

/**
 * Returns all blog posts sorted newest first.
 */
export function getAllBlogPosts(): BlogPost[] {
  const posts: BlogPost[] = [];
  for (const file of listMarkdownFiles(BLOG_DIR)) {
    const slug = file.replace(/\.(md|mdx)$/, '');
    const raw = readMarkdownBySlug(BLOG_DIR, slug);
    if (!raw) continue;
    const { meta, body } = parseFrontmatter(raw);
    const tags = (meta.tags ?? '')
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean);

    posts.push({
      slug,
      title: meta.title ?? slug,
      excerpt: meta.excerpt ?? '',
      publishedAt: meta.publishedAt ?? '2026-12-01',
      author: meta.author ?? 'FinFlow Team',
      tags,
      readingTimeMinutes: calculateReadingTimeMinutes(body),
      coverPublicId: meta.coverPublicId?.trim() || null,
      ogPublicId: meta.ogPublicId?.trim() || null,
      content: body,
    });
  }

  return posts.sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1));
}

/**
 * Loads a single blog post by slug, or null if not found.
 */
export function getBlogPostBySlug(slug: string): BlogPost | null {
  const raw = readMarkdownBySlug(BLOG_DIR, slug);
  if (!raw) return null;
  const { meta, body } = parseFrontmatter(raw);
  const tags = (meta.tags ?? '')
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);

  return {
    slug,
    title: meta.title ?? slug,
    excerpt: meta.excerpt ?? '',
    publishedAt: meta.publishedAt ?? '2026-12-01',
    author: meta.author ?? 'FinFlow Team',
    tags,
    readingTimeMinutes: calculateReadingTimeMinutes(body),
    coverPublicId: meta.coverPublicId?.trim() || null,
    ogPublicId: meta.ogPublicId?.trim() || null,
    content: body,
  };
}

/**
 * Returns all changelog entries sorted newest first.
 */
export function getAllChangelogEntries(): ChangelogEntry[] {
  const entries: ChangelogEntry[] = [];
  for (const file of listMarkdownFiles(CHANGELOG_DIR)) {
    const slug = file.replace(/\.(md|mdx)$/, '');
    const raw = readMarkdownBySlug(CHANGELOG_DIR, slug);
    if (!raw) continue;
    const { meta, body } = parseFrontmatter(raw);

    entries.push({
      slug,
      version: meta.version ?? slug,
      title: meta.title ?? slug,
      releasedAt: meta.releasedAt ?? '2026-12-01',
      category: meta.category ?? 'Release',
      summary: meta.summary ?? '',
      content: body,
    });
  }

  return entries.sort((a, b) => (a.releasedAt < b.releasedAt ? 1 : -1));
}

/**
 * Loads a single changelog entry by slug, or null if not found.
 */
export function getChangelogEntryBySlug(slug: string): ChangelogEntry | null {
  const raw = readMarkdownBySlug(CHANGELOG_DIR, slug);
  if (!raw) return null;
  const { meta, body } = parseFrontmatter(raw);

  return {
    slug,
    version: meta.version ?? slug,
    title: meta.title ?? slug,
    releasedAt: meta.releasedAt ?? '2026-12-01',
    category: meta.category ?? 'Release',
    summary: meta.summary ?? '',
    content: body,
  };
}
