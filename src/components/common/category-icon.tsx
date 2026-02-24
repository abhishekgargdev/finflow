'use client';

import {
  Briefcase,
  Building2,
  Car,
  Coffee,
  CreditCard,
  Dumbbell,
  Film,
  Folder,
  Fuel,
  Gift,
  GraduationCap,
  Heart,
  HeartPulse,
  Home,
  KeyRound,
  Landmark,
  Laptop,
  Percent,
  PieChart,
  PiggyBank,
  Plane,
  Repeat,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { CategoryIconKey } from '@/constants/categories';

const CATEGORY_ICON_MAP: Record<CategoryIconKey, LucideIcon> = {
  utensils: Utensils,
  'shopping-cart': ShoppingCart,
  home: Home,
  car: Car,
  fuel: Fuel,
  zap: Zap,
  wifi: Wifi,
  'shopping-bag': ShoppingBag,
  'heart-pulse': HeartPulse,
  'shield-check': ShieldCheck,
  'graduation-cap': GraduationCap,
  film: Film,
  plane: Plane,
  landmark: Landmark,
  'trending-up': TrendingUp,
  gift: Gift,
  heart: Heart,
  repeat: Repeat,
  folder: Folder,
  briefcase: Briefcase,
  'building-2': Building2,
  laptop: Laptop,
  percent: Percent,
  'pie-chart': PieChart,
  'key-round': KeyRound,
  'rotate-ccw': RotateCcw,
  wallet: Wallet,
  'credit-card': CreditCard,
  'piggy-bank': PiggyBank,
  tag: Tag,
  coffee: Coffee,
  dumbbell: Dumbbell,
};

export interface CategoryIconProps {
  icon: string;
  className?: string;
}

/**
 * Renders a curated lucide-react icon by its persisted key with a safe Tag fallback.
 */
export function CategoryIcon({ icon, className = 'h-4 w-4' }: CategoryIconProps) {
  const Icon = CATEGORY_ICON_MAP[icon as CategoryIconKey] ?? Tag;
  return <Icon className={className} aria-hidden="true" />;
}
