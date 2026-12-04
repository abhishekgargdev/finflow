import type { CurrencyCode } from '@/constants/currencies';
import type { ChartNumberFormat } from '@/constants/insights';
import { formatMoney } from '@/lib/money';

/**
 * Formats any chart metric value consistently across axes, tooltips, KPIs, and tables.
 */
export function formatChartMetricValue(
  value: number,
  format: ChartNumberFormat,
  currency: CurrencyCode,
  compactOverride = false,
): string {
  if (!Number.isFinite(value)) return '—';
  switch (format) {
    case 'currency':
      return formatMoney(Math.round(value), { currency, compact: compactOverride });
    case 'compact_currency':
      return formatMoney(Math.round(value), { currency, compact: true });
    case 'percent':
      return `${value.toFixed(1)}%`;
    case 'integer':
      return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(value));
    case 'number':
    default:
      return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(value);
  }
}

function serializeChartSvg(container: HTMLElement): { svgText: string; width: number; height: number } | null {
  const svg = container.querySelector('svg');
  if (!svg) return null;

  const rect = svg.getBoundingClientRect();
  const width = Math.max(600, Math.round(rect.width || 800));
  const height = Math.max(320, Math.round(rect.height || 400));

  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));

  const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bg.setAttribute('width', '100%');
  bg.setAttribute('height', '100%');
  bg.setAttribute('fill', '#0B1220');
  clone.insertBefore(bg, clone.firstChild);

  const serializer = new XMLSerializer();
  return { svgText: serializer.serializeToString(clone), width, height };
}

async function svgToPngBlob(svgText: string, width: number, height: number): Promise<Blob> {
  const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not rasterize chart SVG'));
      el.src = url;
    });

    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), 'image/png'),
    );
    if (!blob) throw new Error('Failed to create PNG image');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function downloadChartPng(container: HTMLElement | null, filename: string): Promise<boolean> {
  if (!container) return false;
  const serialized = serializeChartSvg(container);
  if (!serialized) return false;
  const blob = await svgToPngBlob(serialized.svgText, serialized.width, serialized.height);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return true;
}

export async function copyChartImageToClipboard(container: HTMLElement | null): Promise<boolean> {
  if (!container || typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
    return false;
  }
  const serialized = serializeChartSvg(container);
  if (!serialized) return false;
  const blob = await svgToPngBlob(serialized.svgText, serialized.width, serialized.height);
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  return true;
}

export function downloadChartSvgClient(container: HTMLElement | null, filename: string): boolean {
  if (!container) return false;
  const serialized = serializeChartSvg(container);
  if (!serialized) return false;
  const blob = new Blob([serialized.svgText], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.svg') ? filename : `${filename}.svg`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return true;
}
