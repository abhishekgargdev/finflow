'use client';

import { Bug, HelpCircle, ImagePlus, Lightbulb, Send, Trash2 } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Textarea } from '@/components/ui/textarea';
import { APP_CONFIG } from '@/constants/app';
import {
  FEEDBACK_TYPE_META,
  FEEDBACK_TYPES,
  SUPPORT_LIMITS,
  type FeedbackType,
} from '@/constants/support';
import { cn } from '@/lib/utils';
import { useSubmitFeedbackMutation } from '../hooks';

export interface FeedbackModalProps {
  open: boolean;
  onClose: () => void;
}

const FEEDBACK_ICONS = {
  bug: Bug,
  idea: Lightbulb,
  question: HelpCircle,
} as const;

export function FeedbackModal({ open, onClose }: FeedbackModalProps) {
  const pathname = usePathname() || '/dashboard';
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [type, setType] = useState<FeedbackType>('idea');
  const [message, setMessage] = useState('');
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const submitMutation = useSubmitFeedbackMutation();

  const resetForm = () => {
    setType('idea');
    setMessage('');
    setScreenshot(null);
    setFileError(null);
    setFormError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    if (submitMutation.isPending) return;
    onClose();
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setScreenshot(null);
      return;
    }

    const allowed = new Set<string>(SUPPORT_LIMITS.ALLOWED_SCREENSHOT_MIME_TYPES);
    if (!allowed.has(file.type)) {
      setFileError('Please select a PNG, JPEG, or WebP screenshot.');
      setScreenshot(null);
      event.target.value = '';
      return;
    }

    if (file.size > SUPPORT_LIMITS.MAX_SCREENSHOT_BYTES) {
      setFileError('Screenshot must be 2 MB or smaller.');
      setScreenshot(null);
      event.target.value = '';
      return;
    }

    setScreenshot(file);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const trimmed = message.trim();
    if (trimmed.length < SUPPORT_LIMITS.MIN_FEEDBACK_MESSAGE_LENGTH) {
      setFormError(
        `Please enter at least ${SUPPORT_LIMITS.MIN_FEEDBACK_MESSAGE_LENGTH} characters.`,
      );
      return;
    }

    try {
      await submitMutation.mutateAsync({
        type,
        message: trimmed,
        currentPage: pathname,
        appVersion: APP_CONFIG.VERSION,
        screenshot,
      });
      resetForm();
      onClose();
    } catch {
      // Handled by useSubmitFeedbackMutation toast
    }
  };

  const activeMeta = FEEDBACK_TYPE_META[type];
  const remainingChars = SUPPORT_LIMITS.MAX_FEEDBACK_MESSAGE_LENGTH - message.length;

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Send Feedback"
      description="Report an issue, suggest a workflow improvement, or ask a question. We attach your current page and app version automatically."
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Type selector */}
        <fieldset disabled={submitMutation.isPending} className="space-y-2">
          <legend className="text-xs font-medium text-fg-secondary">Feedback type</legend>
          <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-3">
            {FEEDBACK_TYPES.map((option) => {
              const Icon = FEEDBACK_ICONS[option];
              const selected = type === option;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => setType(option)}
                  aria-pressed={selected}
                  className={cn(
                    'flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors',
                    selected
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-line bg-surface text-fg-muted hover:bg-surface-subtle hover:text-fg',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{FEEDBACK_TYPE_META[option].badgeLabel}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Message */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="finflow-feedback-message"
              className="text-xs font-medium text-fg-secondary"
            >
              {activeMeta.label}
            </label>
            <span className="text-[11px] text-fg-muted tabular-nums">{remainingChars} left</span>
          </div>
          <Textarea
            id="finflow-feedback-message"
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              if (formError) setFormError(null);
            }}
            maxLength={SUPPORT_LIMITS.MAX_FEEDBACK_MESSAGE_LENGTH}
            rows={4}
            placeholder={activeMeta.placeholder}
            disabled={submitMutation.isPending}
            hasError={Boolean(formError)}
          />
          {formError ? <p className="text-xs text-loss">{formError}</p> : null}
        </div>

        {/* Optional screenshot */}
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-fg-secondary">
            Screenshot{' '}
            <span className="font-normal text-fg-muted">(optional, PNG/JPG/WebP, max 2 MB)</span>
          </span>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFileChange}
            disabled={submitMutation.isPending}
            className="sr-only"
            id="finflow-feedback-screenshot"
          />

          {screenshot ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-subtle/60 px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-fg">{screenshot.name}</p>
                <p className="text-[11px] text-fg-muted tabular-nums">
                  {(screenshot.size / 1024).toFixed(0)} KB ·{' '}
                  {screenshot.type.replace('image/', '').toUpperCase()}
                </p>
              </div>
              <button
                type="button"
                disabled={submitMutation.isPending}
                onClick={() => {
                  setScreenshot(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                aria-label="Remove screenshot"
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-loss/10 hover:text-loss"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <label
              htmlFor="finflow-feedback-screenshot"
              className={cn(
                'flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line px-4 py-3 text-xs font-medium text-fg-muted transition-colors hover:border-line-strong hover:bg-surface-subtle/50 hover:text-fg',
                submitMutation.isPending && 'pointer-events-none opacity-50',
              )}
            >
              <ImagePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Attach a screenshot</span>
            </label>
          )}
          {fileError ? <p className="text-xs text-loss">{fileError}</p> : null}
        </div>

        {/* Auto-attached context line */}
        <p className="pt-1 text-[11px] text-fg-muted tabular-nums">
          Context attached automatically:{' '}
          <span className="font-mono text-fg-secondary">{pathname}</span> ·{' '}
          <span className="font-mono text-fg-secondary">v{APP_CONFIG.VERSION}</span>
        </p>

        <div className="flex items-center justify-end gap-2.5 border-t border-line pt-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClose}
            disabled={submitMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            loading={submitMutation.isPending}
            leftIcon={<Send className="h-3.5 w-3.5" />}
          >
            Submit Feedback
          </Button>
        </div>
      </form>
    </Modal>
  );
}
