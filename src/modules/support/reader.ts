import fs from 'node:fs/promises';
import path from 'node:path';
import { HELP_CATEGORIES, SUPPORT_LIMITS } from '@/constants/support';
import { logger } from '@/lib/logger';
import {
  parseChangelogMarkdown,
  parseHelpMarkdown,
  type ParsedHelpArticle,
} from './calculations';
import type { WhatsNewReleaseDTO } from './schema';

const HELP_CONTENT_DIR = path.resolve(process.cwd(), 'src', 'content', 'help');
const CHANGELOG_PATH = path.resolve(process.cwd(), 'CHANGELOG.md');
const SAFE_MD_FILENAME = /^[a-z0-9-]+\.md$/;

const CATEGORY_ORDER = new Map<string, number>(
  HELP_CATEGORIES.map((category, index) => [category, index]),
);

let cachedArticles: ParsedHelpArticle[] | null = null;

/**
 * Reads and parses all Markdown help articles from src/content/help with strict path confinement.
 */
export async function loadAllHelpArticles(): Promise<ParsedHelpArticle[]> {
  if (cachedArticles && process.env.NODE_ENV === 'production') {
    return cachedArticles;
  }

  try {
    const entries = await fs.readdir(HELP_CONTENT_DIR, { withFileTypes: true });
    const mdFiles = entries
      .filter((entry) => entry.isFile() && SAFE_MD_FILENAME.test(entry.name))
      .map((entry) => entry.name)
      .sort();

    const loaded: ParsedHelpArticle[] = [];

    for (const fileName of mdFiles) {
      const resolved = path.resolve(HELP_CONTENT_DIR, fileName);
      if (!resolved.startsWith(`${HELP_CONTENT_DIR}${path.sep}`)) {
        continue;
      }

      const raw = await fs.readFile(resolved, 'utf8');
      const fallbackSlug = fileName.replace(/\.md$/, '');
      loaded.push(parseHelpMarkdown(raw, fallbackSlug));
    }

    loaded.sort((a, b) => {
      const catDiff = (CATEGORY_ORDER.get(a.category) ?? 99) - (CATEGORY_ORDER.get(b.category) ?? 99);
      if (catDiff !== 0) return catDiff;
      return a.title.localeCompare(b.title);
    });

    if (process.env.NODE_ENV === 'production') {
      cachedArticles = loaded;
    }

    return loaded;
  } catch (error) {
    logger.error('Failed to read help articles from src/content/help', { error });
    return [];
  }
}

/**
 * Reads structured releases directly from root CHANGELOG.md for the in-app What's New modal.
 */
export async function loadChangelogReleases(
  maxReleases: number = SUPPORT_LIMITS.MAX_WHATS_NEW_RELEASES,
): Promise<WhatsNewReleaseDTO[]> {
  try {
    const raw = await fs.readFile(CHANGELOG_PATH, 'utf8');
    return parseChangelogMarkdown(raw, maxReleases);
  } catch (error) {
    logger.error('Failed to parse CHANGELOG.md for What\'s New modal', { error });
    return [];
  }
}
