'use client';

import { Check, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CategoryIcon } from '@/components/common/category-icon';
import {
  CATEGORY_COLOR_OPTIONS,
  CATEGORY_ICON_OPTIONS,
  getCategoryColorOption,
  type CategoryIconKey,
  type CategoryTone,
} from '@/constants/categories';
import { cn } from '@/lib/utils';

export interface ColorPickerProps {
  value: CategoryTone;
  onChange: (color: CategoryTone) => void;
  disabled?: boolean;
  label?: string;
}

/**
 * Reusable semantic color palette selector backed by centralized FinFlow color tokens.
 */
export function ColorPicker({
  value,
  onChange,
  disabled = false,
  label = 'Accent color',
}: ColorPickerProps) {
  return (
    <div className="space-y-2">
      <span className="block text-xs font-medium text-fg-secondary">{label}</span>
      <div className="grid grid-cols-6 sm:grid-cols-12 gap-2" role="radiogroup" aria-label={label}>
        {CATEGORY_COLOR_OPTIONS.map((option) => {
          const selected = option.key === value;
          return (
            <button
              key={option.key}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={option.label}
              title={option.label}
              disabled={disabled}
              onClick={() => onChange(option.key)}
              className={cn(
                'h-9 w-9 min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center transition-transform cursor-pointer',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
                'disabled:opacity-50 disabled:cursor-not-allowed hover:scale-105 active:scale-95',
                option.swatchClass,
                selected && 'ring-2 ring-fg ring-offset-2 ring-offset-canvas scale-105',
              )}
            >
              {selected ? <Check className="h-4 w-4 text-white" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface IconColorPickerProps {
  icon: CategoryIconKey;
  color: CategoryTone;
  onIconChange: (icon: CategoryIconKey) => void;
  onColorChange: (color: CategoryTone) => void;
  disabled?: boolean;
  previewLabel?: string;
}

/**
 * Reusable Icon & Color Picker composite with live preview, searchable lucide icon grid,
 * and semantic color swatches for Categories, Accounts, Budgets, and Goals.
 */
export function IconColorPicker({
  icon,
  color,
  onIconChange,
  onColorChange,
  disabled = false,
  previewLabel = 'Category preview',
}: IconColorPickerProps) {
  const [search, setSearch] = useState('');
  const activeColor = getCategoryColorOption(color);

  const filteredIcons = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return CATEGORY_ICON_OPTIONS;
    return CATEGORY_ICON_OPTIONS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.key.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q),
    );
  }, [search]);

  return (
    <div className="space-y-4">
      {/* Live Preview Header */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-subtle/60 px-3.5 py-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={cn(
              'h-10 w-10 rounded-xl flex items-center justify-center shrink-0 transition-colors',
              activeColor.softBgClass,
              activeColor.textClass,
            )}
          >
            <CategoryIcon icon={icon} className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-fg truncate">{previewLabel}</p>
            <p className="text-xs text-fg-muted truncate">
              {CATEGORY_ICON_OPTIONS.find((item) => item.key === icon)?.label ?? icon} ·{' '}
              {activeColor.label}
            </p>
          </div>
        </div>
      </div>

      {/* Color Swatches */}
      <ColorPicker value={color} onChange={onColorChange} disabled={disabled} />

      {/* Searchable Icon Grid */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-fg-secondary">Icon</span>
          <div className="relative w-44">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-fg-muted"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              disabled={disabled}
              placeholder="Filter icons..."
              aria-label="Filter icons"
              className="w-full h-8 rounded-lg border border-line bg-surface pl-8 pr-2.5 text-xs text-fg placeholder:text-fg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            />
          </div>
        </div>

        <div
          role="radiogroup"
          aria-label="Category icon"
          className="grid grid-cols-6 sm:grid-cols-8 gap-1.5 max-h-44 overflow-y-auto p-1 rounded-xl border border-line bg-surface-subtle/40"
        >
          {filteredIcons.map((item) => {
            const selected = item.key === icon;
            return (
              <button
                key={item.key}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={item.label}
                title={item.label}
                disabled={disabled}
                onClick={() => onIconChange(item.key)}
                className={cn(
                  'h-10 w-full rounded-lg flex items-center justify-center transition-colors cursor-pointer',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  'disabled:opacity-50 disabled:cursor-not-allowed',
                  selected
                    ? cn(activeColor.softBgClass, activeColor.textClass, 'ring-1 ring-current')
                    : 'text-fg-secondary hover:text-fg hover:bg-surface',
                )}
              >
                <CategoryIcon icon={item.key} className="h-[18px] w-[18px]" />
              </button>
            );
          })}
          {filteredIcons.length === 0 ? (
            <p className="col-span-full py-6 text-center text-xs text-fg-muted">
              No icons match &ldquo;{search}&rdquo;
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
