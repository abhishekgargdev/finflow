'use client';

import { ArrowLeft, Moon, Search, Sun } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  AccountBankGlyph,
  AiOrbBadgeGlyph,
  ILLUSTRATION_METADATA,
  Illustration,
  IllustrationFrame,
  InvestmentAssetGlyph,
  type IllustrationFrameSize,
  type IllustrationFrameTone,
  type IllustrationMeta,
} from '@/components/illustrations';
import { AppImage } from '@/components/ui/app-image';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { IMAGE_MANIFEST_LIST } from '@/constants/images';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';
import { useTheme } from '@/providers/theme-provider';

type CategoryFilter = 'all' | IllustrationMeta['category'];

const CATEGORY_TABS: readonly { value: CategoryFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'finance', label: 'Finance Core' },
  { value: 'wealth', label: 'Wealth & AI' },
  { value: 'workspace', label: 'Workspace' },
  { value: 'auth', label: 'Auth & Security' },
  { value: 'system', label: 'System States' },
];

const FRAME_SIZES: readonly IllustrationFrameSize[] = ['sm', 'md', 'lg'];
const FRAME_TONES: readonly IllustrationFrameTone[] = ['accent', 'gain', 'info', 'warning', 'loss'];

const ACCOUNT_TYPES = ['bank', 'cash', 'wallet', 'credit_card'] as const;
const ASSET_TYPES = ['stock', 'mutual_fund', 'etf', 'crypto', 'gold', 'bond'] as const;

export function IllustrationsGallery() {
  const { resolvedTheme, toggleTheme } = useTheme();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [frameSize, setFrameSize] = useState<IllustrationFrameSize>('md');
  const [frameTone, setFrameTone] = useState<IllustrationFrameTone>('accent');

  const filteredIllustrations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ILLUSTRATION_METADATA.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.key.toLowerCase().includes(q) ||
        item.label.toLowerCase().includes(q) ||
        item.defaultAlt.toLowerCase().includes(q)
      );
    });
  }, [category, search]);

  const svgSize = frameSize === 'sm' ? 'sm' : frameSize === 'lg' ? 'lg' : 'md';

  return (
    <div className="min-h-dvh bg-canvas text-fg">
      <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href={ROUTES.HOME}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-muted hover:text-fg transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Home</span>
            </Link>
            <span className="text-line">/</span>
            <h1 className="text-sm sm:text-base font-semibold tracking-tight truncate">
              FinFlow Illustration &amp; Image System (Dev)
            </h1>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={toggleTheme}
            leftIcon={
              resolvedTheme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )
            }
          >
            {resolvedTheme === 'dark' ? 'Light theme' : 'Dark theme'}
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-12">
        {/* Controls */}
        <section className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_TABS.map((tab) => {
                const active = category === tab.value;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setCategory(tab.value)}
                    className={cn(
                      'px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer min-h-[36px]',
                      active
                        ? 'border-accent bg-accent-soft text-fg'
                        : 'border-line bg-surface text-fg-secondary hover:border-line-strong',
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="w-full lg:w-72">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter 38 illustrations..."
                aria-label="Filter illustrations"
                leftSlot={<Search className="h-4 w-4 text-fg-muted" aria-hidden="true" />}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-fg-muted font-medium">Frame size:</span>
              {FRAME_SIZES.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setFrameSize(sz)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg border uppercase font-medium cursor-pointer',
                    frameSize === sz
                      ? 'border-accent bg-accent-soft text-fg'
                      : 'border-line bg-surface text-fg-muted hover:text-fg',
                  )}
                >
                  {sz}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-fg-muted font-medium">Glow tone:</span>
              {FRAME_TONES.map((tone) => (
                <button
                  key={tone}
                  type="button"
                  onClick={() => setFrameTone(tone)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg border capitalize font-medium cursor-pointer',
                    frameTone === tone
                      ? 'border-accent bg-accent-soft text-fg'
                      : 'border-line bg-surface text-fg-muted hover:text-fg',
                  )}
                >
                  {tone}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 38 SVG Illustrations */}
        <section className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold tracking-tight">
              Original Vector Illustrations ({filteredIllustrations.length} / {ILLUSTRATION_METADATA.length})
            </h2>
            <span className="text-xs text-fg-muted">
              CSS token colors · Dark &amp; Light parity · Reduced-motion safe
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredIllustrations.map((item) => (
              <Card key={item.key} variant="glass" padding="md" className="flex flex-col gap-4">
                <div className="flex items-center justify-center py-3 rounded-xl bg-canvas/50 border border-line/60">
                  <IllustrationFrame size={frameSize} tone={frameTone} floating={false}>
                    <Illustration name={item.key} size={svgSize} alt={item.defaultAlt} />
                  </IllustrationFrame>
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-fg truncate">{item.label}</p>
                    <code className="text-[11px] font-mono text-accent shrink-0">{item.key}</code>
                  </div>
                  <p className="text-xs text-fg-muted line-clamp-2 leading-relaxed">
                    {item.defaultAlt}
                  </p>
                </div>
              </Card>
            ))}
          </div>
        </section>

        {/* Domain Glyphs */}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold tracking-tight">
            Domain Geometric Glyphs (Zero Brand Logos)
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card variant="glass" padding="md" className="space-y-3">
              <p className="text-sm font-semibold">AccountBankGlyph</p>
              <div className="grid grid-cols-4 gap-2">
                {ACCOUNT_TYPES.map((t) => (
                  <div
                    key={t}
                    className="flex flex-col items-center gap-1.5 rounded-xl border border-line bg-surface-subtle/50 p-3"
                  >
                    <AccountBankGlyph type={t} className="h-6 w-6 text-accent" />
                    <span className="text-[11px] text-fg-muted">{t}</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card variant="glass" padding="md" className="space-y-3">
              <p className="text-sm font-semibold">InvestmentAssetGlyph</p>
              <div className="grid grid-cols-3 gap-2">
                {ASSET_TYPES.map((t) => (
                  <div
                    key={t}
                    className="flex flex-col items-center gap-1.5 rounded-xl border border-line bg-surface-subtle/50 p-2.5"
                  >
                    <InvestmentAssetGlyph assetType={t} className="h-5 w-5 text-gain" />
                    <span className="text-[11px] text-fg-muted truncate max-w-full">{t}</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card variant="glass" padding="md" className="space-y-3">
              <p className="text-sm font-semibold">AiOrbBadgeGlyph</p>
              <div className="flex items-center justify-center py-5">
                <div className="h-14 w-14 rounded-full bg-gradient-to-br from-accent via-accent to-gain text-white flex items-center justify-center shadow-lg shadow-accent/30">
                  <AiOrbBadgeGlyph className="h-7 w-7" />
                </div>
              </div>
            </Card>
          </div>
        </section>

        {/* WebP Manifest Images */}
        <section className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold tracking-tight">
              WebP Manifest Assets ({IMAGE_MANIFEST_LIST.length} slots)
            </h2>
            <span className="text-xs text-fg-muted">
              Rendered via AppImage with blurDataURL + automatic SVG fallback
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {IMAGE_MANIFEST_LIST.map((asset) => (
              <Card key={asset.key} variant="glass" padding="md" className="space-y-4">
                <AppImage
                  imageKey={asset.key}
                  alt={asset.alt}
                  sizes="(max-width: 768px) 100vw, 560px"
                />
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <code className="font-mono font-semibold text-accent">{asset.key}</code>
                    <span className="text-fg-muted tabular-nums">
                      {asset.width}×{asset.height} · {asset.aspectRatio}
                    </span>
                  </div>
                  <p className="text-fg-secondary">{asset.alt}</p>
                  <p className="text-fg-muted">
                    Fallback: <code className="font-mono text-fg">{asset.fallbackIllustration}</code> ·
                    Routes: {asset.usedIn.join(', ')}
                  </p>
                </div>
              </Card>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
