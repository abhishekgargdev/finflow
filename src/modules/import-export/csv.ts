import { IMPORT_LIMITS } from '@/constants/import-export';

const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection (DDE / CSV injection) by prefixing
 * untrusted string values that start with formula trigger characters.
 */
export function sanitizeSpreadsheetCell(value: string): string {
  if (!value) return '';
  const trimmedLeading = value;
  if (FORMULA_PREFIX_REGEX.test(trimmedLeading)) {
    return `'${trimmedLeading}`;
  }
  return trimmedLeading;
}

/**
 * Escapes a single CSV field per RFC 4180 and neutralizes formula injection on text cells.
 */
export function formatCsvCell(
  value: string | number | boolean | null | undefined,
  isNumeric = false,
): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }

  const text = isNumeric ? value : sanitizeSpreadsheetCell(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * Formats a row of values as a single CRLF-terminated RFC-4180 CSV line.
 */
export function formatCsvRow(
  cells: readonly (string | number | boolean | null | undefined)[],
  numericColumns?: ReadonlySet<number>,
): string {
  return `${cells.map((cell, index) => formatCsvCell(cell, numericColumns?.has(index) ?? false)).join(',')}\r\n`;
}

/**
 * RFC-4180 compliant CSV parser supporting UTF-8 BOM, quoted fields, escaped quotes,
 * embedded commas, embedded newlines, and CRLF/LF line endings.
 */
export function parseCsvText(rawText: string): string[][] {
  const text = rawText.charCodeAt(0) === 0xfeff ? rawText.slice(1) : rawText;
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows.filter((row) => row.some((cell) => cell.trim().length > 0));
}

/**
 * Creates a chunked UTF-8 ReadableStream for exporting arbitrarily large CSV datasets
 * without buffering the full serialized string in memory.
 */
export function createCsvReadableStream(
  headers: readonly string[],
  rows: readonly (readonly (string | number | boolean | null | undefined)[])[],
  numericColumns?: ReadonlySet<number>,
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const chunkSize = IMPORT_LIMITS.CSV_STREAM_CHUNK_ROWS;
  let offset = 0;
  let headerSent = false;

  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (!headerSent) {
        headerSent = true;
        // Prepend UTF-8 BOM so Microsoft Excel detects UTF-8 currency symbols cleanly
        const headerLine = `\uFEFF${formatCsvRow(headers)}`;
        controller.enqueue(encoder.encode(headerLine));
        if (rows.length === 0) {
          controller.close();
        }
        return;
      }

      if (offset >= rows.length) {
        controller.close();
        return;
      }

      const end = Math.min(offset + chunkSize, rows.length);
      let chunk = '';
      for (let idx = offset; idx < end; idx += 1) {
        chunk += formatCsvRow(rows[idx], numericColumns);
      }
      offset = end;
      controller.enqueue(encoder.encode(chunk));

      if (offset >= rows.length) {
        controller.close();
      }
    },
  });
}
