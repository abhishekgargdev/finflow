import crypto from 'node:crypto';
import { getEnv } from '@/config/env';
import { CACHE_KEYS, CACHE_TTL_SECONDS } from '@/constants/cache';
import { logger } from '@/lib/logger';
import { cacheGet, cacheSet } from '@/lib/redis';
import { classifyHeadlineSentiment } from '@/modules/investments/calculations';
import type { MarketNewsItemDTO } from '@/modules/investments/schema';

const NEWS_TIMEOUT_MS = 5000;

function sanitizeExternalUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/<[^>]*>/g, '')
    .trim();
}

function extractXmlTag(block: string, tag: string): string {
  const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i');
  const match = regex.exec(block);
  return match ? decodeXmlEntities(match[1]) : '';
}

/**
 * Parses Google News RSS XML safely using deterministic regex tag extraction.
 */
export function parseGoogleNewsRss(xml: string, symbol: string, limit: number): MarketNewsItemDTO[] {
  const items: MarketNewsItemDTO[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;

  while ((match = itemRegex.exec(xml)) !== null && items.length < limit) {
    const block = match[1];
    const rawTitle = extractXmlTag(block, 'title');
    const rawLink = extractXmlTag(block, 'link');
    const pubDate = extractXmlTag(block, 'pubDate');
    const sourceTag = extractXmlTag(block, 'source');

    const safeUrl = sanitizeExternalUrl(rawLink);
    if (!rawTitle || !safeUrl) continue;

    // Google News titles often end with " - Source Name"
    let title = rawTitle;
    let source = sourceTag || 'Google News';
    const dashIndex = rawTitle.lastIndexOf(' - ');
    if (dashIndex > 12) {
      title = rawTitle.slice(0, dashIndex).trim();
      if (!sourceTag) {
        source = rawTitle.slice(dashIndex + 3).trim();
      }
    }

    const parsedDate = pubDate ? new Date(pubDate) : new Date();
    const publishedAt = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();

    items.push({
      id: crypto.createHash('sha1').update(`${symbol}:${safeUrl}`).digest('hex').slice(0, 16),
      symbol,
      title,
      source,
      url: safeUrl,
      publishedAt,
      sentiment: classifyHeadlineSentiment(title),
    });
  }

  return items;
}

async function fetchFromNewsApi(
  query: string,
  symbol: string,
  limit: number,
): Promise<MarketNewsItemDTO[] | null> {
  const apiKey = getEnv().NEWS_API_KEY;
  if (!apiKey) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NEWS_TIMEOUT_MS);
  try {
    const url = `https://newsapi.org/v2/everything?q=${encodeURIComponent(query)}&language=en&sortBy=publishedAt&pageSize=${Math.min(limit, 15)}`;
    const res = await fetch(url, {
      headers: { 'x-api-key': apiKey, accept: 'application/json' },
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) return null;

    const payload = (await res.json()) as {
      articles?: Array<{
        title?: string;
        url?: string;
        publishedAt?: string;
        source?: { name?: string };
      }>;
    };

    const items: MarketNewsItemDTO[] = [];
    for (const article of payload.articles ?? []) {
      const safeUrl = article.url ? sanitizeExternalUrl(article.url) : null;
      const title = article.title?.trim();
      if (!title || !safeUrl || title === '[Removed]') continue;
      items.push({
        id: crypto.createHash('sha1').update(`${symbol}:${safeUrl}`).digest('hex').slice(0, 16),
        symbol,
        title,
        source: article.source?.name?.trim() || 'NewsAPI',
        url: safeUrl,
        publishedAt: article.publishedAt || new Date().toISOString(),
        sentiment: classifyHeadlineSentiment(title),
      });
      if (items.length >= limit) break;
    }
    return items;
  } catch (error) {
    logger.warn('NewsAPI request failed; falling back to Google News RSS', { symbol, error });
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFromGoogleNewsRss(
  query: string,
  symbol: string,
  limit: number,
): Promise<MarketNewsItemDTO[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NEWS_TIMEOUT_MS);
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN:en`;
    const res = await fetch(url, {
      headers: { 'user-agent': 'FinFlowNewsReader/1.0' },
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const xml = await res.text();
    return parseGoogleNewsRss(xml, symbol, limit);
  } catch (error) {
    logger.warn('Google News RSS request failed', { symbol, error });
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches market headlines for a specific holding symbol/name, cached in Redis for 30 minutes.
 * Uses NewsAPI when NEWS_API_KEY is configured and falls back to Google News RSS automatically.
 */
export async function fetchSymbolNews(params: {
  symbol: string;
  name?: string;
  limit?: number;
}): Promise<MarketNewsItemDTO[]> {
  const symbol = params.symbol.trim().toUpperCase();
  const limit = Math.min(Math.max(1, params.limit ?? 6), 15);
  const query = params.name ? `${params.name} ${symbol} stock OR finance` : `${symbol} stock finance`;
  const cacheKey = CACHE_KEYS.MARKET_NEWS(`${symbol}:${limit}`);

  const cached = await cacheGet<MarketNewsItemDTO[]>(cacheKey);
  if (cached) return cached;

  let items = await fetchFromNewsApi(query, symbol, limit);
  if (!items || items.length === 0) {
    items = await fetchFromGoogleNewsRss(query, symbol, limit);
  }

  if (items.length > 0) {
    await cacheSet(cacheKey, items, CACHE_TTL_SECONDS.MARKET_NEWS);
  }

  return items;
}

/**
 * Fetches deduplicated headlines across a user's held symbols.
 */
export async function fetchPortfolioNews(
  targets: Array<{ symbol: string; name: string }>,
  limit = 12,
): Promise<MarketNewsItemDTO[]> {
  const topTargets = targets.slice(0, 6);
  if (topTargets.length === 0) return [];

  const perSymbol = Math.max(2, Math.ceil(limit / topTargets.length));
  const lists = await Promise.all(
    topTargets.map((t) => fetchSymbolNews({ symbol: t.symbol, name: t.name, limit: perSymbol })),
  );

  const seenUrls = new Set<string>();
  const merged: MarketNewsItemDTO[] = [];

  for (const list of lists) {
    for (const item of list) {
      if (seenUrls.has(item.url)) continue;
      seenUrls.add(item.url);
      merged.push(item);
    }
  }

  return merged
    .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
    .slice(0, limit);
}
