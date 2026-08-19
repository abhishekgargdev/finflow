import fs from 'node:fs/promises';
import path from 'node:path';
import { DOCS_CATALOG, findDocEntryBySlug, type DocCatalogEntry } from './catalog';

export interface DocHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface LoadedDocPage {
  entry: DocCatalogEntry;
  content: string;
  headings: DocHeading[];
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*_~[\]()]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

export function extractMarkdownHeadings(markdown: string): DocHeading[] {
  const headings: DocHeading[] = [];
  const lines = markdown.split(/\r?\n/);
  let inCodeFence = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;

    const match = /^(#{2,3})\s+(.+)$/.exec(trimmed);
    if (!match) continue;
    const level = match[1].length as 2 | 3;
    const text = match[2].replace(/\s+#+\s*$/, '').trim();
    const id = slugifyHeading(text);
    if (id) {
      headings.push({ id, text, level });
    }
  }

  return headings;
}

export function resolveSafeDocFilePath(entry: DocCatalogEntry, rootDir = process.cwd()): string {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedFile = path.resolve(resolvedRoot, entry.relativePath);

  if (
    resolvedFile !== resolvedRoot &&
    !resolvedFile.startsWith(`${resolvedRoot}${path.sep}`)
  ) {
    throw new Error('Resolved documentation path escapes workspace boundary');
  }
  return resolvedFile;
}

export async function loadCuratedDoc(slug?: string): Promise<LoadedDocPage> {
  const entry = findDocEntryBySlug(slug);
  const filePath = resolveSafeDocFilePath(entry);

  try {
    const content = await fs.readFile(filePath, 'utf8');
    return {
      entry,
      content,
      headings: extractMarkdownHeadings(content),
    };
  } catch {
    return {
      entry,
      content: `# ${entry.title}\n\nDocumentation file \`${entry.relativePath}\` is not yet available.`,
      headings: [],
    };
  }
}

export function getDocsCatalog(): readonly DocCatalogEntry[] {
  return DOCS_CATALOG;
}
