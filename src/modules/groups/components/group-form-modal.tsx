'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { FieldWrapper } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import {
  CURRENCIES,
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';
import { GROUP_COLORS, GROUP_ICONS, type GroupIconKey } from '@/constants/groups';
import { cn } from '@/lib/utils';
import { GroupIcon } from '@/modules/groups/components/group-icon';
import type { CreateGroupInput, GroupSummaryCardDTO } from '@/modules/groups/schema';

export interface GroupFormModalProps {
  open: boolean;
  onClose: () => void;
  editingGroup?: GroupSummaryCardDTO | null;
  submitting: boolean;
  onSubmit: (payload: CreateGroupInput) => Promise<void> | void;
}

interface DraftMemberRow {
  id: string;
  name: string;
  email: string;
}

const CURRENCY_OPTIONS = SUPPORTED_CURRENCY_CODES.map((code) => ({
  value: code,
  label: `${CURRENCIES[code].symbol} ${code} — ${CURRENCIES[code].name}`,
}));

export function GroupFormModal({
  open,
  onClose,
  editingGroup = null,
  submitting,
  onSubmit,
}: GroupFormModalProps) {
  const [name, setName] = useState(editingGroup?.name ?? '');
  const [icon, setIcon] = useState<GroupIconKey>(editingGroup?.icon ?? 'users');
  const [color, setColor] = useState<string>(editingGroup?.color ?? GROUP_COLORS[0]);
  const [currency, setCurrency] = useState<CurrencyCode>(
    editingGroup?.currency ?? DEFAULT_CURRENCY,
  );
  const [draftMembers, setDraftMembers] = useState<DraftMemberRow[]>([]);
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleAddDraftMember = () => {
    const trimmedName = memberName.trim();
    if (!trimmedName) return;
    setDraftMembers((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${prev.length}`,
        name: trimmedName,
        email: memberEmail.trim().toLowerCase(),
      },
    ]);
    setMemberName('');
    setMemberEmail('');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (name.trim().length === 0) {
      setError('Enter a group name');
      return;
    }
    setError(null);
    await onSubmit({
      name: name.trim(),
      icon,
      color,
      currency,
      members: draftMembers.map((m) => ({
        name: m.name,
        email: m.email || undefined,
      })),
    });
  };

  return (
    <Modal
      open={open}
      onClose={submitting ? () => undefined : onClose}
      title={editingGroup ? 'Edit Group' : 'Create Expense Group'}
      description={
        editingGroup
          ? 'Update the group display settings and default currency.'
          : 'Invite members by email or add non-registered friends by name.'
      }
      size="md"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="group-form" loading={submitting}>
            {editingGroup ? 'Save Changes' : 'Create Group'}
          </Button>
        </>
      }
    >
      <form id="group-form" onSubmit={handleSubmit} className="space-y-4">
        <FieldWrapper label="Group Name" htmlFor="group-name" required error={error ?? undefined}>
          <Input
            id="group-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Goa Trip 2026, Flat 4B Rent"
            disabled={submitting}
            autoFocus
          />
        </FieldWrapper>

        <FieldWrapper label="Currency" htmlFor="group-currency">
          <Select
            id="group-currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
            options={CURRENCY_OPTIONS}
            disabled={submitting}
          />
        </FieldWrapper>

        <div className="space-y-2">
          <span className="text-xs font-medium text-fg-secondary block">Icon</span>
          <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
            {GROUP_ICONS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setIcon(key)}
                aria-label={`Select ${key} icon`}
                className={cn(
                  'h-10 rounded-xl border flex items-center justify-center transition-colors cursor-pointer',
                  icon === key
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-line bg-surface-subtle/50 text-fg-muted hover:text-fg',
                )}
              >
                <GroupIcon icon={key} className="h-4 w-4" />
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-medium text-fg-secondary block">Accent Color</span>
          <div className="flex flex-wrap items-center gap-2">
            {GROUP_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setColor(hex)}
                aria-label={`Select color ${hex}`}
                style={{ backgroundColor: hex }}
                className={cn(
                  'h-7 w-7 rounded-full transition-transform cursor-pointer',
                  color === hex ? 'ring-2 ring-offset-2 ring-offset-surface ring-fg scale-110' : 'opacity-80 hover:opacity-100',
                )}
              />
            ))}
          </div>
        </div>

        {!editingGroup ? (
          <div className="space-y-3 pt-2 border-t border-line">
            <div>
              <p className="text-xs font-semibold text-fg">Add Initial Members (Optional)</p>
              <p className="text-xs text-fg-muted mt-0.5">
                Provide an email to send an invite link, or leave email blank to add as a guest.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-5">
                <Input
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  placeholder="Name (e.g., Rohan)"
                  disabled={submitting}
                />
              </div>
              <div className="sm:col-span-5">
                <Input
                  type="email"
                  value={memberEmail}
                  onChange={(e) => setMemberEmail(e.target.value)}
                  placeholder="Email (optional)"
                  disabled={submitting}
                />
              </div>
              <div className="sm:col-span-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleAddDraftMember}
                  disabled={!memberName.trim() || submitting}
                  className="w-full"
                  aria-label="Add member to list"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {draftMembers.length > 0 ? (
              <ul className="divide-y divide-line/60 rounded-xl border border-line px-3">
                {draftMembers.map((m) => (
                  <li key={m.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-medium text-fg">{m.name}</span>
                      <span className="text-fg-muted ml-2">
                        {m.email ? m.email : 'Guest member'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftMembers((prev) => prev.filter((item) => item.id !== m.id))
                      }
                      aria-label={`Remove ${m.name}`}
                      className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-fg-muted hover:text-loss hover:bg-loss-soft/50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </form>
    </Modal>
  );
}
