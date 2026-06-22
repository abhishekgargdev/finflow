'use client';

import {
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ADVISOR_SUGGESTED_CHIPS, AI_SERVICE_LIMITS } from '@/constants/advisor';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';
import {
  useAdvisorChatStream,
  useAiSettingsQuery,
  useConversationDetailQuery,
  useConversationsQuery,
  useDeleteConversationMutation,
} from '../hooks';
import { AdvisorAnswerCard, AdvisorStreamingBubble } from './advisor-answer-card';

export function AdvisorChatPanel() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  const settingsQuery = useAiSettingsQuery();
  const aiEnabled = settingsQuery.data?.aiEnabled ?? true;
  const conversationsQuery = useConversationsQuery(true);
  const detailQuery = useConversationDetailQuery(selectedId);
  const deleteMutation = useDeleteConversationMutation();
  const chat = useAdvisorChatStream(ROUTES.AI_ADVISOR);
  const { loadMessages } = chat;

  useEffect(() => {
    if (selectedId && detailQuery.data) {
      loadMessages(detailQuery.data.id, detailQuery.data.messages);
    }
  }, [selectedId, detailQuery.data, loadMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chat.messages.length, chat.streamingText]);

  const handleNewChat = () => {
    setSelectedId(null);
    chat.loadMessages(null, []);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.trim() || chat.isStreaming) return;
    const text = draft;
    setDraft('');
    void chat.sendMessage(text);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    await deleteMutation.mutateAsync(deleteTargetId);
    if (selectedId === deleteTargetId || chat.conversationId === deleteTargetId) {
      handleNewChat();
    }
    setDeleteTargetId(null);
  };

  const chips = ADVISOR_SUGGESTED_CHIPS[ROUTES.AI_ADVISOR];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <Card variant="glass" padding="md" className="lg:col-span-4 space-y-3 h-fit">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-fg">Conversations</h2>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleNewChat}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
          >
            New chat
          </Button>
        </div>

        {conversationsQuery.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : !conversationsQuery.data || conversationsQuery.data.length === 0 ? (
          <p className="text-xs text-fg-muted py-6 text-center">
            Your saved advisory threads will appear here.
          </p>
        ) : (
          <ul className="space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
            {conversationsQuery.data.map((conv) => {
              const active = (selectedId ?? chat.conversationId) === conv.id;
              return (
                <li
                  key={conv.id}
                  className={cn(
                    'group flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors',
                    active
                      ? 'border-accent/40 bg-accent-soft/25'
                      : 'border-line bg-surface-subtle/40 hover:border-line-strong',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(conv.id)}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <p className="text-xs font-medium text-fg truncate">{conv.title}</p>
                    <p className="text-[11px] text-fg-muted">
                      {conv.messageCount} messages
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTargetId(conv.id)}
                    aria-label={`Delete conversation ${conv.title}`}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-fg-muted hover:text-loss hover:bg-loss/10 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card variant="glass" padding="lg" className="lg:col-span-8 flex flex-col min-h-[540px] gap-4">
        <div className="flex-1 overflow-y-auto space-y-4 pr-1 max-h-[540px]">
          {chat.messages.length === 0 && !chat.isStreaming ? (
            <div className="space-y-5 py-4">
              <EmptyState
                illustration="aiOrb"
                illustrationTone="accent"
                title="Ask FinFlow AI Advisor"
                description="Every answer gives you WHAT to do, WHY grounded in your real FinFlow metrics, and WHERE to click in the app."
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {chips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={!aiEnabled || chat.isStreaming}
                    onClick={() => void chat.sendMessage(chip)}
                    className="text-left rounded-xl border border-line bg-surface-subtle/50 hover:border-accent/50 px-4 py-3 text-xs text-fg transition-colors cursor-pointer disabled:opacity-50 flex items-start gap-2"
                  >
                    <MessageSquare className="h-3.5 w-3.5 text-accent shrink-0 mt-0.5" />
                    <span>{chip}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {chat.messages.map((msg) =>
            msg.role === 'user' ? (
              <div
                key={msg.id}
                className="ml-8 sm:ml-16 rounded-2xl bg-accent-soft/40 border border-accent/25 px-4 py-3 text-sm text-fg"
              >
                {msg.content}
              </div>
            ) : (
              <AdvisorAnswerCard key={msg.id} message={msg} />
            ),
          )}

          {chat.isStreaming ? <AdvisorStreamingBubble text={chat.streamingText} /> : null}
          <div ref={endRef} />
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2 pt-3 border-t border-line">
          <Input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={
              aiEnabled
                ? 'Ask about budgets, savings rate, debt payoff, or portfolio risk…'
                : 'Enable AI Advisor in Settings to start chatting'
            }
            disabled={!aiEnabled || chat.isStreaming}
            maxLength={AI_SERVICE_LIMITS.MAX_USER_MESSAGE_LENGTH}
            aria-label="Message AI Advisor"
            className="flex-1"
          />
          {chat.isStreaming ? (
            <Button
              type="button"
              variant="outline"
              onClick={chat.stopStreaming}
              leftIcon={<Square className="h-3.5 w-3.5" />}
            >
              Stop
            </Button>
          ) : (
            <Button
              type="submit"
              disabled={!aiEnabled || draft.trim().length < 2}
              rightIcon={<Send className="h-3.5 w-3.5" />}
            >
              Send
            </Button>
          )}
        </form>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete conversation?"
        description="This will soft-delete the thread and its messages from your chat history."
        confirmLabel="Delete"
        variant="danger"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
