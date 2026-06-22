'use client';

import { ArrowUpRight, Compass, Lightbulb, Sparkles, Target } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { ADVISOR_DISCLAIMER } from '@/constants/advisor';
import type { MessageDTO } from '../schema';

export interface AdvisorAnswerCardProps {
  message: MessageDTO;
  onNavigate?: () => void;
}

export function AdvisorAnswerCard({ message, onNavigate }: AdvisorAnswerCardProps) {
  const structured = message.structured;

  return (
    <div className="rounded-2xl border border-line bg-surface-subtle/60 backdrop-blur-md p-4 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          FinFlow AI Advisor
        </span>
        {message.provider ? (
          <Badge variant="neutral" className="uppercase text-[10px]">
            {message.provider}
          </Badge>
        ) : null}
      </div>

      {structured ? (
        <div className="space-y-3">
          <div className="rounded-xl border border-accent/25 bg-accent-soft/20 p-3 space-y-1">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-accent">
              <Target className="h-3.5 w-3.5" aria-hidden="true" />
              What to do
            </p>
            <p className="text-xs sm:text-sm text-fg leading-relaxed whitespace-pre-line">
              {structured.what}
            </p>
          </div>

          <div className="rounded-xl border border-line bg-surface/60 p-3 space-y-1">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-fg-secondary">
              <Lightbulb className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
              Why (from your numbers)
            </p>
            <p className="text-xs sm:text-sm text-fg-secondary leading-relaxed whitespace-pre-line">
              {structured.why}
            </p>
          </div>

          {structured.where.length > 0 ? (
            <div className="space-y-1.5">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-fg-muted">
                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                Where to take action
              </p>
              <div className="flex flex-wrap gap-2">
                {structured.where.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={onNavigate}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-accent/30 bg-accent-soft/30 hover:bg-accent-soft/50 text-xs font-medium text-accent transition-colors"
                  >
                    <span>{link.label}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <p className="text-xs sm:text-sm text-fg leading-relaxed whitespace-pre-line">
          {message.content}
        </p>
      )}

      <p className="text-[11px] text-fg-muted pt-2 border-t border-line/60">
        {message.disclaimer ?? ADVISOR_DISCLAIMER}
      </p>
    </div>
  );
}

export function AdvisorStreamingBubble({ text }: { text: string }) {
  return (
    <div className="rounded-2xl border border-accent/35 bg-surface-subtle/70 backdrop-blur-md p-4 space-y-2.5">
      <div className="flex items-center gap-2 text-xs font-medium text-accent">
        <Sparkles className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
        <span>Analyzing your FinFlow numbers…</span>
      </div>
      {text.length > 0 ? (
        <p className="text-xs sm:text-sm text-fg leading-relaxed whitespace-pre-line">{text}</p>
      ) : (
        <div className="flex items-center gap-1.5 py-1" aria-label="AI typing indicator">
          <span className="h-2 w-2 rounded-full bg-accent animate-bounce" />
          <span className="h-2 w-2 rounded-full bg-accent animate-bounce [animation-delay:120ms]" />
          <span className="h-2 w-2 rounded-full bg-accent animate-bounce [animation-delay:240ms]" />
        </div>
      )}
    </div>
  );
}
