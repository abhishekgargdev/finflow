'use client';

import { ArrowUpRight, Send, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { DASHBOARD_LIMITS, type DashboardRange } from '@/constants/dashboard';
import { useDashboardAdvisorMutation } from '@/modules/dashboard/hooks';
import type { DashboardAdvisorAnswerDTO } from '@/modules/dashboard/schema';

export interface AiAdvisorDrawerProps {
  open: boolean;
  onClose: () => void;
  range: DashboardRange;
  from?: string;
  to?: string;
  periodLabel: string;
  initialPrompt?: string;
}

interface AdvisorExchange {
  id: string;
  question: string;
  result: DashboardAdvisorAnswerDTO;
}

const SUGGESTED_QUESTIONS = [
  'Where can I trim spending without impacting essentials?',
  'How healthy is my current savings rate and cash buffer?',
  'Which upcoming bills or credit cards should I prioritize?',
  'What is driving my financial health score right now?',
] as const;

export function AiAdvisorDrawer({
  open,
  onClose,
  range,
  from,
  to,
  periodLabel,
  initialPrompt = '',
}: AiAdvisorDrawerProps) {
  const [question, setQuestion] = useState(initialPrompt);
  const [exchanges, setExchanges] = useState<AdvisorExchange[]>([]);
  const advisorMutation = useDashboardAdvisorMutation();

  const submitQuestion = async (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed.length < 3 || advisorMutation.isPending) return;

    try {
      const result = await advisorMutation.mutateAsync({
        question: trimmed,
        range,
        from: range === 'custom' ? from : undefined,
        to: range === 'custom' ? to : undefined,
      });

      setExchanges((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${prev.length}`,
          question: trimmed,
          result,
        },
      ]);
      setQuestion('');
    } catch {
      // Handled by mutation error toast
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitQuestion(question);
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="FinFlow AI Advisor"
      description={`Grounded in your real ${periodLabel} metrics · PII stripped`}
      className="md:max-w-lg"
      footer={
        <form onSubmit={handleSubmit} className="w-full flex items-center gap-2">
          <Input
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="Ask about your cash flow, budgets, or savings..."
            maxLength={DASHBOARD_LIMITS.MAX_ADVISOR_QUESTION_CHARS}
            disabled={advisorMutation.isPending}
            aria-label="Ask FinFlow AI Advisor"
            className="flex-1"
          />
          <Button
            type="submit"
            loading={advisorMutation.isPending}
            disabled={question.trim().length < 3}
            rightIcon={<Send className="h-3.5 w-3.5" />}
            className="shrink-0"
          >
            Ask
          </Button>
        </form>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-accent/25 bg-accent-soft/25 p-3.5 text-xs text-fg-secondary space-y-1">
          <p className="font-medium text-fg inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            Context-aware financial guidance
          </p>
          <p>
            FinFlow only shares aggregated metrics from your selected window ({periodLabel})—never
            your name, email, account numbers, or raw notes.
          </p>
        </div>

        {exchanges.length === 0 ? (
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-fg-muted">Suggested prompts</p>
            <div className="grid grid-cols-1 gap-2">
              {SUGGESTED_QUESTIONS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={advisorMutation.isPending}
                  onClick={() => void submitQuestion(prompt)}
                  className="text-left rounded-xl border border-line bg-surface-subtle/50 hover:border-accent/50 hover:bg-surface-subtle px-3.5 py-2.5 text-xs text-fg flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <span>{prompt}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-fg-muted shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {exchanges.map((entry) => (
              <div key={entry.id} className="space-y-2.5">
                <div className="ml-6 rounded-xl bg-accent-soft/40 border border-accent/25 px-3.5 py-2.5 text-xs text-fg">
                  {entry.question}
                </div>

                <div className="mr-2 rounded-xl border border-line bg-surface-subtle/50 p-3.5 space-y-2.5">
                  <p className="text-xs text-fg leading-relaxed">{entry.result.answer}</p>
                  {entry.result.bulletPoints.length > 0 ? (
                    <ul className="space-y-1.5 list-disc pl-4 text-xs text-fg-secondary">
                      {entry.result.bulletPoints.map((point, idx) => (
                        <li key={idx}>{point}</li>
                      ))}
                    </ul>
                  ) : null}
                  <p className="text-[11px] text-fg-muted pt-1 border-t border-line/60">
                    {entry.result.disclaimer}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}

        <p className="text-[11px] text-fg-muted">
          {DASHBOARD_LIMITS.FINANCIAL_ADVICE_DISCLAIMER}
        </p>
      </div>
    </Drawer>
  );
}
