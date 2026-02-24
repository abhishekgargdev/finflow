'use client';

import { CategoryIcon } from '@/components/common/category-icon';
import { CATEGORY_MAP, getCategoryColorOption } from '@/constants/categories';
import { cn } from '@/lib/utils';

export interface CategoryBadgeProps {
  categoryId: string;
  labelOverride?: string;
  iconOverride?: string;
  colorOverride?: string;
  compact?: boolean;
  className?: string;
}

export function CategoryBadge({
  categoryId,
  labelOverride,
  iconOverride,
  colorOverride,
  compact = false,
  className,
}: CategoryBadgeProps) {
  const category = CATEGORY_MAP[categoryId];
  const iconKey = iconOverride ?? category?.icon ?? 'tag';
  const colorOption = getCategoryColorOption(colorOverride ?? category?.tone ?? 'slate');
  const label = labelOverride ?? category?.name ?? categoryId;

  return (
    <span className={cn('inline-flex items-center gap-2 min-w-0', className)}>
      <span
        className={cn(
          'inline-flex items-center justify-center rounded-lg shrink-0',
          compact ? 'h-6 w-6' : 'h-7 w-7',
          colorOption.softBgClass,
          colorOption.textClass,
        )}
        aria-hidden="true"
      >
        <CategoryIcon icon={iconKey} className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
      </span>
      <span className="text-sm text-fg truncate">{label}</span>
    </span>
  );
}
