'use client';

import { motion, useReducedMotion } from 'motion/react';
import { Maximize2, Send, Square } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AiOrbBadgeGlyph } from '@/components/illustrations';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { ADVISOR_SUGGESTED_CHIPS, AI_SERVICE_LIMITS } from '@/constants/advisor';
import { ROUTES } from '@/constants/routes';
import { useAdvisorChatStream, useAiSettingsQuery } from '../hooks';
import { AdvisorAnswerCard, AdvisorStreamingBubble } from './advisor-answer-card';

function getChipsForPath(pathname: string): readonly string[] {
  if (ADVISOR_SUGGESTED_CHIPS[pathname]) {
    return ADVISOR_SUGGESTED_CHIPS[pathname];
  }
  const matchedKey = Object.keys(ADVISOR_SUGGESTED_CHIPS).find(
    (key) => key !== '/' && pathname.startsWith(key),
  );
  return matchedKey
    ? ADVISOR_SUGGESTED_CHIPS[matchedKey]
    : ADVISOR_SUGGESTED_CHIPS[ROUTES.DASHBOARD];
}

export function FloatingAiOrb() {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const settingsQuery = useAiSettingsQuery();
  const aiEnabled = settingsQuery.data?.aiEnabled ?? true;
  const chat = useAdvisorChatStream(pathname);
  const chips = getChipsForPath(pathname);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chat.messages.length, chat.streamingText]);

  // Hide the floating orb on /advisor and /onboarding to prevent duplicate or distracting UI.
  if (pathname === ROUTES.AI_ADVISOR || pathname === ROUTES.ONBOARDING) {
    return null;
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.trim() || chat.isStreaming) return;
    const text = draft;
    setDraft('');
    void chat.sendMessage(text);
  };

  return (
    <>
      <div data-tour="ai-orb" className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-40">
        <motion.button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open FinFlow AI Advisor"
          whileHover={prefersReducedMotion ? undefined : { scale: 1.06 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
          className="relative h-14 w-14 rounded-full bg-gradient-to-br from-accent via-accent to-gain text-white shadow-lg shadow-accent/35 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
        >
          {!prefersReducedMotion && aiEnabled ? (
            <span
              className="absolute inset-0 rounded-full bg-accent/40 animate-ping"
              aria-hidden="true"
            />
          ) : null}
          <AiOrbBadgeGlyph className="relative h-7 w-7" />
        </motion.button>
      </div>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="FinFlow AI Advisor"
        description={`Context-aware coaching for ${pathname === '/' ? 'Overview' : pathname.replace('/', '')}`}
      >
        <div className="flex flex-col h-full min-h-[70dvh] justify-between gap-4">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-line">
            <span className="text-xs text-fg-muted">
              Answers include WHAT, WHY, and direct FinFlow links.
            </span>
            <Link
              href={ROUTES.AI_ADVISOR}
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline shrink-0"
            >
              <span>Full workspace</span>
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {!aiEnabled ? (
            <div className="rounded-xl border border-line bg-surface-subtle/60 p-4 space-y-2">
              <p className="text-sm font-semibold text-fg">AI Advisor is turned off</p>
              <p className="text-xs text-fg-muted">
                You opted out of AI processing in Settings. Re-enable AI anytime to chat or generate
                personalized plans.
              </p>
              <Link
                href={ROUTES.SETTINGS}
                onClick={() => setOpen(false)}
                className="inline-flex text-xs font-medium text-accent hover:underline"
              >
                Open Settings
              </Link>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {chat.messages.length === 0 && !chat.isStreaming ? (
                <div className="space-y-2.5 pt-2">
                  <p className="text-xs font-medium text-fg-secondary">Suggested for this page</p>
                  <div className="space-y-2">
                    {chips.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => void chat.sendMessage(chip)}
                        className="w-full text-left rounded-xl border border-line bg-surface-subtle/50 hover:border-accent/50 px-3.5 py-2.5 text-xs text-fg transition-colors cursor-pointer"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {chat.messages.map((msg) =>
                msg.role === 'user' ? (
                  <div
                    key={msg.id}
                    className="ml-8 rounded-2xl bg-accent-soft/40 border border-accent/25 px-3.5 py-2.5 text-xs sm:text-sm text-fg"
                  >
                    {msg.content}
                  </div>
                ) : (
                  <AdvisorAnswerCard
                    key={msg.id}
                    message={msg}
                    onNavigate={() => setOpen(false)}
                  />
                ),
              )}

              {chat.isStreaming ? <AdvisorStreamingBubble text={chat.streamingText} /> : null}
              <div ref={scrollEndRef} />
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex items-center gap-2 pt-2 border-t border-line">
            <Input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={aiEnabled ? 'Ask about your money…' : 'AI disabled in Settings'}
              disabled={!aiEnabled || chat.isStreaming}
              maxLength={AI_SERVICE_LIMITS.MAX_USER_MESSAGE_LENGTH}
              aria-label="Ask FinFlow AI Advisor"
              className="flex-1"
            />
            {chat.isStreaming ? (
              <Button
                type="button"
                variant="outline"
                onClick={chat.stopStreaming}
                aria-label="Stop response"
              >
                <Square className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button
                type="submit"
                disabled={!aiEnabled || draft.trim().length < 2}
                aria-label="Send message"
              >
                <Send className="h-4 w-4" />
              </Button>
            )}
          </form>
        </div>
      </Drawer>
    </>
  );
}
