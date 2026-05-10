'use client';

import {
  Briefcase,
  Car,
  Coffee,
  Gift,
  Heart,
  Home,
  Plane,
  Sparkles,
  Users,
  Utensils,
} from 'lucide-react';
import { GROUP_COLORS, type GroupIconKey } from '@/constants/groups';
import { cn } from '@/lib/utils';
import type { GroupMemberDTO } from '@/modules/groups/schema';

const ICON_MAP: Record<GroupIconKey, typeof Users> = {
  users: Users,
  plane: Plane,
  home: Home,
  utensils: Utensils,
  car: Car,
  briefcase: Briefcase,
  heart: Heart,
  gift: Gift,
  sparkles: Sparkles,
  coffee: Coffee,
};

export function GroupIcon({
  icon,
  className = 'h-5 w-5',
}: {
  icon: GroupIconKey;
  className?: string;
}) {
  const Icon = ICON_MAP[icon] ?? Users;
  return <Icon className={className} aria-hidden="true" />;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function MemberAvatarStack({
  members,
  maxVisible = 5,
  size = 'sm',
}: {
  members: readonly Pick<GroupMemberDTO, 'memberId' | 'name' | 'status'>[];
  maxVisible?: number;
  size?: 'sm' | 'md';
}) {
  const visible = members.slice(0, maxVisible);
  const overflow = Math.max(0, members.length - maxVisible);
  const dimClass = size === 'md' ? 'h-9 w-9 text-xs' : 'h-7 w-7 text-[11px]';

  return (
    <div className="flex items-center -space-x-2" aria-label={`${members.length} group members`}>
      {visible.map((member, index) => {
        const bgColor = GROUP_COLORS[index % GROUP_COLORS.length];
        return (
          <span
            key={member.memberId}
            title={`${member.name} (${member.status})`}
            style={{ backgroundColor: `${bgColor}24`, color: bgColor, borderColor: `${bgColor}55` }}
            className={cn(
              dimClass,
              'rounded-full border font-semibold inline-flex items-center justify-center ring-2 ring-surface shrink-0 select-none',
            )}
          >
            {getInitials(member.name)}
          </span>
        );
      })}
      {overflow > 0 ? (
        <span
          className={cn(
            dimClass,
            'rounded-full border border-line bg-surface-subtle text-fg-muted font-medium inline-flex items-center justify-center ring-2 ring-surface shrink-0 tabular-nums',
          )}
        >
          +{overflow}
        </span>
      ) : null}
    </div>
  );
}
