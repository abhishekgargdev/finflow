'use client';

import { CalendarClock, Mail, Pause, Play, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { ReportScheduleFrequency, ReportType } from '@/constants/reports';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import {
  useCreateScheduleMutation,
  useDeleteScheduleMutation,
  useReportSchedulesQuery,
  useUpdateScheduleMutation,
} from '../hooks';
import type { ReportConfigInput } from '../schema';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export interface ScheduleReportModalProps {
  open: boolean;
  onClose: () => void;
  reportType: ReportType;
  reportTitle: string;
  savedReportId: string | null;
  config: ReportConfigInput;
}

export function ScheduleReportModal({
  open,
  onClose,
  reportType,
  reportTitle,
  savedReportId,
  config,
}: ScheduleReportModalProps) {
  const [name, setName] = useState(reportTitle);
  const [frequency, setFrequency] = useState<ReportScheduleFrequency>('monthly');
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [recipientEmail, setRecipientEmail] = useState('');

  const { data: schedules = [], isLoading } = useReportSchedulesQuery();
  const createMutation = useCreateScheduleMutation();
  const updateMutation = useUpdateScheduleMutation();
  const deleteMutation = useDeleteScheduleMutation();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await createMutation.mutateAsync({
      name: name.trim() || reportTitle,
      reportType,
      savedReportId,
      frequency,
      dayOfWeek,
      dayOfMonth,
      recipientEmail: recipientEmail.trim() || undefined,
      config,
      active: true,
    });
    setRecipientEmail('');
  };

  const selectClass =
    'w-full h-11 rounded-xl border border-line bg-surface-subtle/60 px-3 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Schedule PDF Report Emails"
      description="Receive this report automatically as a branded PDF attachment via Nodemailer."
      size="lg"
    >
      <div className="space-y-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-fg-muted">Schedule Name</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Monthly Cash Flow PDF"
                required
                disabled={createMutation.isPending}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-fg-muted">Cadence</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as ReportScheduleFrequency)}
                className={selectClass}
                disabled={createMutation.isPending}
              >
                <option value="weekly">Weekly (PDF attached)</option>
                <option value="monthly">Monthly (PDF attached)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {frequency === 'weekly' ? (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-fg-muted">Day of Week</label>
                <select
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(Number(e.target.value))}
                  className={selectClass}
                  disabled={createMutation.isPending}
                >
                  {WEEKDAYS.map((day, idx) => (
                    <option key={day} value={idx}>
                      Every {day}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-fg-muted">Day of Month (1–28)</label>
                <Input
                  type="number"
                  min={1}
                  max={28}
                  value={dayOfMonth}
                  onChange={(e) => setDayOfMonth(Number(e.target.value))}
                  disabled={createMutation.isPending}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-fg-muted">
                Recipient Email (optional, defaults to your account)
              </label>
              <Input
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="Leave blank to use your sign-in email"
                disabled={createMutation.isPending}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={createMutation.isPending}
              leftIcon={<CalendarClock className="h-4 w-4" />}
            >
              Create Schedule
            </Button>
          </div>
        </form>

        <div className="pt-4 border-t border-line space-y-2.5">
          <h3 className="text-xs font-semibold text-fg">Active & Paused Schedules</h3>
          {isLoading ? (
            <p className="text-xs text-fg-muted">Loading schedules…</p>
          ) : schedules.length === 0 ? (
            <p className="text-xs text-fg-muted">No scheduled reports configured yet.</p>
          ) : (
            <div className="space-y-2">
              {schedules.map((sched) => (
                <div
                  key={sched.id}
                  className="rounded-xl border border-line bg-surface-subtle/40 px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-fg truncate">{sched.name}</p>
                    <p className="text-[11px] text-fg-muted mt-0.5 flex items-center gap-1.5 flex-wrap">
                      <Mail className="h-3 w-3 shrink-0" />
                      <span className="truncate">{sched.recipientEmail}</span>
                      <span>·</span>
                      <span>
                        {sched.frequency === 'weekly'
                          ? `Weekly (${WEEKDAYS[sched.dayOfWeek] ?? 'Mon'})`
                          : `Monthly (Day ${sched.dayOfMonth})`}
                      </span>
                      <span>·</span>
                      <span className={sched.active ? 'text-gain font-medium' : 'text-fg-muted'}>
                        {sched.active ? 'Active' : 'Paused'}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        updateMutation.mutate({ id: sched.id, input: { active: !sched.active } })
                      }
                      aria-label={sched.active ? 'Pause schedule' : 'Resume schedule'}
                    >
                      {sched.active ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => deleteMutation.mutate(sched.id)}
                      aria-label="Delete schedule"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-loss" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
