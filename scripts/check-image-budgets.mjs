import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const MAX_BYTES = 150 * 1024; // 150 KB per image asset
const ALLOWED_EXTENSIONS = new Set(['.webp', '.avif', '.svg', '.png', '.jpg', '.jpeg', '.ico']);
const RASTER_DIRS = ['public/images', 'src/assets/images'];

function formatKb(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function walkFiles(dir) {
  const fullDir = path.join(ROOT, dir);
  if (!fs.existsSync(fullDir)) return [];
  const entries = fs.readdirSync(fullDir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const abs = path.join(fullDir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFiles(path.join(dir, entry.name)));
    } else if (entry.isFile()) {
      files.push({ rel: path.relative(ROOT, abs), abs });
    }
  }
  return files;
}

function extractManifestPaths() {
  const manifestFile = path.join(ROOT, 'src/constants/images.ts');
  if (!fs.existsSync(manifestFile)) return [];
  const raw = fs.readFileSync(manifestFile, 'utf8');
  const matches = [...raw.matchAll(/(?:src|darkSrc|lightSrc):\s*['"]([^'"]+)['"]/g)];
  return Array.from(new Set(matches.map((m) => m[1])));
}

let hasViolation = false;
const checked = [];

for (const dir of RASTER_DIRS) {
  for (const file of walkFiles(dir)) {
    const ext = path.extname(file.abs).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) continue;
    const size = fs.statSync(file.abs).size;
    const overBudget = size > MAX_BYTES;
    const isNonModernMarketingAsset =
      file.rel.startsWith('public/images/') && ext !== '.webp' && ext !== '.avif' && ext !== '.svg';

    if (overBudget || isNonModernMarketingAsset) {
      hasViolation = true;
    }

    checked.push({
      file: file.rel,
      size: formatKb(size),
      bytes: size,
      status: overBudget
        ? 'OVER_BUDGET (>150 KB)'
        : isNonModernMarketingAsset
          ? 'USE_WEBP_OR_AVIF'
          : 'OK',
    });
  }
}

const manifestPaths = extractManifestPaths();
const missingManifestFiles = [];
for (const assetUrl of manifestPaths) {
  if (assetUrl.startsWith('/')) {
    const diskPath = path.join(ROOT, 'public', assetUrl.slice(1));
    if (!fs.existsSync(diskPath)) {
      hasViolation = true;
      missingManifestFiles.push(assetUrl);
    }
  }
}

console.log('\nFinFlow Image Budget Audit (max 150.0 KB per image)\n');
console.table(checked);

if (missingManifestFiles.length > 0) {
  console.error('\nMissing manifest files on disk:', missingManifestFiles);
}

if (hasViolation) {
  console.error('\nImage budget check failed. Compress or convert offending assets to WebP/AVIF under 150 KB.');
  process.exit(1);
}

console.log(
  `\nPassed: ${checked.length} image asset(s) within 150 KB budget and ${manifestPaths.length} manifest path(s) verified.\n`,
);
