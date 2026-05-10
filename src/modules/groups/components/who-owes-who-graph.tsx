'use client';

import { motion } from 'motion/react';
import { useState } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import type { CurrencyCode } from '@/constants/currencies';
import { formatMoney } from '@/lib/money';
import type { MemberBalanceDTO, SimplifiedDebtDTO } from '@/modules/groups/schema';
import { getInitials } from '@/modules/groups/components/group-icon';

export interface WhoOwesWhoGraphProps {
  members: readonly MemberBalanceDTO[];
  debts: readonly SimplifiedDebtDTO[];
  currency: CurrencyCode;
  onSelectDebt?: (debt: SimplifiedDebtDTO) => void;
}

/**
 * Interactive SVG directed graph visualizing simplified who-owes-who settlement flows.
 */
export function WhoOwesWhoGraph({
  members,
  debts,
  currency,
  onSelectDebt,
}: WhoOwesWhoGraphProps) {
  const [hoveredMemberId, setHoveredMemberId] = useState<string | null>(null);

  if (debts.length === 0) {
    return (
      <EmptyState
        illustration="successCheck"
        illustrationTone="gain"
        title="Everyone is settled up"
        description="There are zero pending transfers between members in this group."
        className="py-10"
      />
    );
  }

  // Only plot members participating in active simplified transfers (keeps large groups crisp)
  const activeIds = new Set<string>();
  for (const debt of debts) {
    activeIds.add(debt.fromMemberId);
    activeIds.add(debt.toMemberId);
  }
  const activeMembers = members.filter((m) => activeIds.has(m.memberId));

  const width = 560;
  const height = 310;
  const cx = width / 2;
  const cy = height / 2;
  const rx = activeMembers.length <= 2 ? 150 : 195;
  const ry = activeMembers.length <= 2 ? 0 : 104;

  const positions = new Map<string, { x: number; y: number }>();
  activeMembers.forEach((member, idx) => {
    const angle =
      activeMembers.length === 2
        ? idx === 0
          ? Math.PI
          : 0
        : -Math.PI / 2 + (idx * 2 * Math.PI) / activeMembers.length;
    positions.set(member.memberId, {
      x: cx + rx * Math.cos(angle),
      y: cy + ry * Math.sin(angle),
    });
  });

  const nodeRadius = 26;

  return (
    <div className="space-y-3">
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[340px] max-h-[320px] select-none"
          role="img"
          aria-label={`Simplified debt graph with ${debts.length} transfer(s)`}
        >
          <defs>
            <marker
              id="groupDebtArrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#38BDF8" />
            </marker>
          </defs>

          {/* Directed Debt Edges */}
          {debts.map((debt, index) => {
            const fromPos = positions.get(debt.fromMemberId);
            const toPos = positions.get(debt.toMemberId);
            if (!fromPos || !toPos) return null;

            const dx = toPos.x - fromPos.x;
            const dy = toPos.y - fromPos.y;
            const dist = Math.max(1, Math.hypot(dx, dy));
            const ux = dx / dist;
            const uy = dy / dist;

            const startX = fromPos.x + ux * (nodeRadius + 4);
            const startY = fromPos.y + uy * (nodeRadius + 4);
            const endX = toPos.x - ux * (nodeRadius + 10);
            const endY = toPos.y - uy * (nodeRadius + 10);

            // Gentle curve perpendicular to the edge so overlapping chords stay legible
            const curveOffset = activeMembers.length > 2 ? (index % 2 === 0 ? 22 : -22) : -28;
            const midX = (startX + endX) / 2 - uy * curveOffset;
            const midY = (startY + endY) / 2 + ux * curveOffset;

            const highlighted =
              hoveredMemberId === null ||
              hoveredMemberId === debt.fromMemberId ||
              hoveredMemberId === debt.toMemberId;

            const labelText = formatMoney(debt.amountMinor, {
              currency,
              hideDecimals: debt.amountMinor % 100 === 0,
            });

            return (
              <g
                key={`${debt.fromMemberId}-${debt.toMemberId}`}
                className={onSelectDebt ? 'cursor-pointer' : undefined}
                opacity={highlighted ? 1 : 0.25}
                onClick={() => onSelectDebt?.(debt)}
              >
                <motion.path
                  d={`M ${startX} ${startY} Q ${midX} ${midY} ${endX} ${endY}`}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth={highlighted && hoveredMemberId ? 2.5 : 1.75}
                  markerEnd="url(#groupDebtArrow)"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.55, delay: index * 0.08 }}
                />

                <rect
                  x={midX - 40}
                  y={midY - 12}
                  width={80}
                  height={22}
                  rx={6}
                  fill="var(--color-surface)"
                  stroke="var(--color-line)"
                  strokeWidth={1}
                />
                <text
                  x={midX}
                  y={midY + 3}
                  textAnchor="middle"
                  className="fill-fg text-[11px] font-semibold tabular-nums"
                >
                  {labelText}
                </text>
              </g>
            );
          })}

          {/* Member Nodes */}
          {activeMembers.map((member) => {
            const pos = positions.get(member.memberId);
            if (!pos) return null;

            const isCreditor = member.netBalanceMinor > 0;
            const ringColor = isCreditor ? '#22C55E' : '#FB7185';
            const fillBg = isCreditor ? 'rgba(34,197,94,0.14)' : 'rgba(251,113,133,0.14)';

            return (
              <g
                key={member.memberId}
                transform={`translate(${pos.x}, ${pos.y})`}
                onMouseEnter={() => setHoveredMemberId(member.memberId)}
                onMouseLeave={() => setHoveredMemberId(null)}
                className="cursor-pointer"
              >
                <circle r={nodeRadius} fill={fillBg} stroke={ringColor} strokeWidth={2} />
                <text
                  y={4}
                  textAnchor="middle"
                  className="fill-fg text-xs font-semibold"
                >
                  {getInitials(member.name)}
                </text>
                <text
                  y={nodeRadius + 15}
                  textAnchor="middle"
                  className="fill-fg-secondary text-[11px] font-medium"
                >
                  {member.name.length > 14 ? `${member.name.slice(0, 12)}…` : member.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <p className="text-xs text-fg-muted text-center">
        Hover a member to highlight their flows, or click any transfer amount to record settlement.
      </p>
    </div>
  );
}
