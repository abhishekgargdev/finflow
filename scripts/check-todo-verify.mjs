#!/usr/bin/env node
/**
 * Scans rendered JSX/TSX and src/content/* modules for forbidden `TODO-VERIFY` strings.
 * Strips line and block comments so internal developer reminders remain allowed
 * while rendered UI copy stays clean.
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const TARGET_DIRS = ['src/app', 'src/components', 'src/content', 'src/modules'];
const MARKER = 'TODO-VERIFY';

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

function shouldScanFile(relPath) {
  const normalized = relPath.replace(/\\/g, '/');
  if (normalized.includes('/__tests__/')) return false;
  if (normalized.startsWith('src/content/') && /\.(ts|tsx|md|mdx)$/.test(normalized)) {
    return true;
  }
  return normalized.endsWith('.tsx');
}

function walk(dir) {
  const absDir = path.join(ROOT, dir);
  if (!fs.existsSync(absDir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    const absPath = path.join(absDir, entry.name);
    const relPath = path.relative(ROOT, absPath);
    if (entry.isDirectory()) {
      results.push(...walk(relPath));
    } else if (entry.isFile() && shouldScanFile(relPath)) {
      results.push({ absPath, relPath });
    }
  }
  return results;
}

const violations = [];
for (const dir of TARGET_DIRS) {
  for (const file of walk(dir)) {
    const raw = fs.readFileSync(file.absPath, 'utf8');
    const codeOnly = file.relPath.endsWith('.md') || file.relPath.endsWith('.mdx')
      ? raw
      : stripComments(raw);
    if (!codeOnly.includes(MARKER)) continue;

    const lines = codeOnly.split('\n');
    lines.forEach((line, idx) => {
      if (line.includes(MARKER)) {
        violations.push({
          file: file.relPath.replace(/\\/g, '/'),
          line: idx + 1,
          snippet: line.trim().slice(0, 120),
        });
      }
    });
  }
}

if (violations.length > 0) {
  process.stderr.write(
    `Found ${violations.length} forbidden "${MARKER}" occurrence(s) in rendered JSX or content files:\n`,
  );
  for (const v of violations) {
    process.stderr.write(`  - ${v.file}:${v.line} -> ${v.snippet}\n`);
  }
  process.exit(1);
}

process.stdout.write(`Passed: 0 "${MARKER}" markers found in JSX or rendered content modules.\n`);
