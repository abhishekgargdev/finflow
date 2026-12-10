#!/usr/bin/env node
/**
 * FinFlow Security & Dependency Audit Script
 * 1. Scans src/ for accidental hardcoded secrets or forbidden NEXT_PUBLIC_* secret prefixes.
 * 2. Runs `npm audit --omit=dev --audit-level=high` when network is available.
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');

const SECRET_PATTERNS = [
  { name: 'Google API key literal', regex: /AIza[0-9A-Za-z_-]{35}/g },
  { name: 'AWS access key literal', regex: /AKIA[0-9A-Z]{16}/g },
  { name: 'Private key PEM block', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { name: 'MongoDB credential URI', regex: /mongodb\+srv:\/\/[^:\s]+:[^@\s]+@/g },
  {
    name: 'Forbidden NEXT_PUBLIC secret exposure',
    regex: /NEXT_PUBLIC_(?:GEMINI_API_KEY|AUTH_SECRET|ENCRYPTION_KEY|CRON_SECRET|TURNSTILE_SECRET_KEY|MONGODB_URI)/g,
  },
];

function walkFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === '__tests__') continue;
      results.push(...walkFiles(full));
    } else if (/\.(ts|tsx|js|mjs|json)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

const findings = [];
for (const file of walkFiles(SRC_DIR)) {
  const content = fs.readFileSync(file, 'utf8');
  const rel = path.relative(ROOT, file);
  for (const pattern of SECRET_PATTERNS) {
    pattern.regex.lastIndex = 0;
    if (pattern.regex.test(content)) {
      findings.push({ file: rel, rule: pattern.name });
    }
  }
}

if (findings.length > 0) {
  process.stderr.write('SECURITY AUDIT FAILED — Potential secret exposure detected:\n');
  for (const f of findings) {
    process.stderr.write(`  - ${f.file}: ${f.rule}\n`);
  }
  process.exit(1);
}

process.stdout.write('Secret pattern scan passed (0 exposures in src/).\n');

if (process.env.SKIP_NPM_AUDIT === '1') {
  process.stdout.write('Skipped npm audit (SKIP_NPM_AUDIT=1).\n');
  process.exit(0);
}

try {
  execSync('npm audit --omit=dev --audit-level=high', { stdio: 'inherit' });
  process.stdout.write('Dependency vulnerability audit passed.\n');
} catch (error) {
  const status = typeof error === 'object' && error !== null && 'status' in error ? error.status : 1;
  process.stderr.write(
    `npm audit exited with code ${status}. Review vulnerabilities or re-run with network access.\n`,
  );
  process.exit(process.env.CI === 'true' ? Number(status || 1) : 0);
}
