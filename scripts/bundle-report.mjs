#!/usr/bin/env node
/**
 * FinFlow Per-Route Bundle Budget Report
 * Reads .next/app-build-manifest.json and reports uncompressed JS chunk sizes per route.
 */

import fs from 'node:fs';
import path from 'node:path';

const NEXT_DIR = path.join(process.cwd(), '.next');
const MANIFEST_PATH = path.join(NEXT_DIR, 'app-build-manifest.json');
const BUDGET_KB = 850;

if (!fs.existsSync(MANIFEST_PATH)) {
  process.stdout.write(
    'No .next/app-build-manifest.json found. Run `npm run build` before `npm run report:bundle`.\n',
  );
  process.exit(0);
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
const pages = manifest.pages ?? {};
const rows = [];

for (const [route, chunks] of Object.entries(pages)) {
  let totalBytes = 0;
  for (const chunk of chunks) {
    const chunkPath = path.join(NEXT_DIR, chunk);
    if (fs.existsSync(chunkPath)) {
      totalBytes += fs.statSync(chunkPath).size;
    }
  }
  rows.push({
    route,
    kb: Math.round((totalBytes / 1024) * 10) / 10,
    chunks: chunks.length,
  });
}

rows.sort((a, b) => b.kb - a.kb);

process.stdout.write(`FinFlow Route Bundle Report (budget: ${BUDGET_KB} KB raw JS)\n`);
process.stdout.write('------------------------------------------------------------\n');
let overBudget = 0;
for (const row of rows.slice(0, 25)) {
  const flag = row.kb > BUDGET_KB ? ' [OVER BUDGET]' : '';
  if (row.kb > BUDGET_KB) overBudget += 1;
  process.stdout.write(
    `${row.route.padEnd(40)} ${String(row.kb).padStart(7)} KB (${row.chunks} chunks)${flag}\n`,
  );
}
process.stdout.write(`\nTotal routes inspected: ${rows.length}, over budget: ${overBudget}\n`);
