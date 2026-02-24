'use client';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';

export interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS: ReadonlyArray<{
  group: string;
  items: ReadonlyArray<{ keys: string[]; label: string }>;
}> = [
  {
    group: 'Global Navigation',
    items: [
      { keys: ['Ctrl / ⌘', 'K'], label: 'Open Command Palette' },
      { keys: ['?'], label: 'Open Keyboard Shortcuts' },
      { keys: ['Esc'], label: 'Close active modal or drawer' },
    ],
  },
  {
    group: 'Quick Capture',
    items: [
      { keys: ['Alt', 'E'], label: 'Quick Add Expense (online or offline)' },
      { keys: ['Alt', 'I'], label: 'Quick Add Income (online or offline)' },
    ],
  },
  {
    group: 'Accessibility',
    items: [
      { keys: ['Tab'], label: 'Reveal Skip to Main Content & move focus' },
      { keys: ['↑', '↓'], label: 'Navigate Command Palette & dropdown lists' },
      { keys: ['Enter'], label: 'Activate focused control or command' },
    ],
  },
];

export function KeyboardShortcutsModal({ open, onClose }: KeyboardShortcutsModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Keyboard Shortcuts"
      description="Navigate FinFlow rapidly with keyboard-first shortcuts and accessible focus controls."
      size="sm"
      footer={
        <Button variant="primary" size="sm" onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="space-y-5">
        {SHORTCUT_GROUPS.map((section) => (
          <div key={section.group} className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
              {section.group}
            </h3>
            <div className="divide-y divide-line rounded-xl border border-line bg-surface-subtle/40 px-3">
              {section.items.map((item) => (
                <div
                  key={item.label}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <span className="text-fg-secondary">{item.label}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    {item.keys.map((key) => (
                      <kbd
                        key={key}
                        className="rounded-md border border-line bg-surface px-1.5 py-0.5 text-[11px] font-medium text-fg"
                      >
                        {key}
                      </kbd>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
