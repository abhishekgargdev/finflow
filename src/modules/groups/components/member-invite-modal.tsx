'use client';

import { Mail, Trash2, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { FieldWrapper } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import type { CurrencyCode } from '@/constants/currencies';
import { formatMoney } from '@/lib/money';
import type { AddGroupMemberInput, GroupMemberDTO, MemberBalanceDTO } from '@/modules/groups/schema';

export interface MemberInviteModalProps {
  open: boolean;
  onClose: () => void;
  members: readonly GroupMemberDTO[];
  memberBalances: readonly MemberBalanceDTO[];
  createdBy: string;
  currency: CurrencyCode;
  adding: boolean;
  removing: boolean;
  onAddMember: (input: AddGroupMemberInput) => Promise<void> | void;
  onRemoveMember: (memberId: string) => Promise<void> | void;
}

export function MemberInviteModal({
  open,
  onClose,
  members,
  memberBalances,
  createdBy,
  currency,
  adding,
  removing,
  onAddMember,
  onRemoveMember,
}: MemberInviteModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [sendInvite, setSendInvite] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const balanceMap = new Map(memberBalances.map((b) => [b.memberId, b.netBalanceMinor]));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!name.trim()) {
      setError('Member name is required');
      return;
    }
    setError(null);
    await onAddMember({
      name: name.trim(),
      email: email.trim() ? email.trim().toLowerCase() : undefined,
      sendInvite,
    });
    setName('');
    setEmail('');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Group Members"
      description="Invite friends via Nodemailer email link or add non-registered guest members by name."
      size="md"
    >
      <div className="space-y-5">
        <form onSubmit={handleSubmit} className="space-y-3 pb-4 border-b border-line">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FieldWrapper label="Name" htmlFor="invite-member-name" required error={error ?? undefined}>
              <Input
                id="invite-member-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Priya Nair"
                disabled={adding}
              />
            </FieldWrapper>
            <FieldWrapper label="Email (optional)" htmlFor="invite-member-email">
              <Input
                id="invite-member-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="priya@example.com"
                disabled={adding}
              />
            </FieldWrapper>
          </div>

          {email.trim().length > 0 ? (
            <label className="flex items-center gap-2 text-xs text-fg-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={sendInvite}
                onChange={(e) => setSendInvite(e.target.checked)}
                className="rounded border-line accent-accent"
              />
              <Mail className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              Send FinFlow invitation email with 7-day join link
            </label>
          ) : null}

          <div className="flex justify-end">
            <Button
              type="submit"
              size="sm"
              loading={adding}
              leftIcon={<UserPlus className="h-3.5 w-3.5" />}
            >
              {email.trim() ? 'Invite Member' : 'Add Guest'}
            </Button>
          </div>
        </form>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-fg">Current Members ({members.length})</p>
          <ul className="divide-y divide-line/60">
            {members.map((member) => {
              const net = balanceMap.get(member.memberId) ?? 0;
              const isCreator = member.userId === createdBy;
              const canRemove = !isCreator && net === 0;

              return (
                <li
                  key={member.memberId}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-fg truncate">
                      {member.name}
                      {isCreator ? (
                        <span className="text-fg-muted font-normal ml-1.5">· Creator</span>
                      ) : null}
                    </p>
                    <p className="text-fg-muted truncate">
                      {member.email ?? 'Guest member'} ·{' '}
                      <span className="capitalize">{member.status}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {net !== 0 ? (
                      <span className="text-[11px] text-fg-muted tabular-nums">
                        {formatMoney(Math.abs(net), { currency, hideDecimals: true })} unsettled
                      </span>
                    ) : null}
                    {canRemove ? (
                      <button
                        type="button"
                        disabled={removing}
                        onClick={() => void onRemoveMember(member.memberId)}
                        aria-label={`Remove ${member.name}`}
                        className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-fg-muted hover:text-loss hover:bg-loss-soft/50 transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </Modal>
  );
}
