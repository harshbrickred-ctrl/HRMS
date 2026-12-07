import { useState } from 'react';
import { StatusChip } from '../../ess/components/StatusChip';
import { ActivityFeed, CommandPanel, MetricRow, MetricTile } from '../../workspace/admin';
import { Page } from '../kit';

/**
 * Notifications, System settings and Jobs have no backend yet. These pages show sample
 * data and say so, so nobody mistakes them for live status.
 */
function Preview() {
  return (
    <p className="la-note" role="note">
      Preview data. This page is not connected to a live service yet.
    </p>
  );
}

const MAIL = [
  { id: 'm-1', to: 'harsh.yadav@brickredsys.in', subject: 'Leave pending review', status: 'Delivered' },
  { id: 'm-2', to: 'kabir.singh@peopleos.local', subject: 'Attendance exception', status: 'Queued' },
  { id: 'm-3', to: 'old.address@example.com', subject: 'Password reset', status: 'Bounced' },
];

const JOBS = [
  { name: 'Leave reminders', lastRun: '29 Sep, 08:00', status: 'Ok' },
  { name: 'Leave accrual (daily)', lastRun: 'Runs from the leave cron', status: 'Ok' },
  { name: 'Payroll export', lastRun: '28 Sep, 18:00', status: 'Retrying' },
];

export function AdminNotificationsPage() {
  const issues = MAIL.filter((item) => item.status !== 'Delivered').length;
  return (
    <Page title="Notifications" subtitle="Outbound mail health for reminders and system messages.">
      <Preview />
      <MetricRow>
        <MetricTile label="Messages" value={MAIL.length} />
        <MetricTile label="Delivered" value={MAIL.length - issues} />
        <MetricTile label="Need attention" value={issues} hint={issues ? 'Queued or bounced' : 'Clear'} />
      </MetricRow>
      <CommandPanel title="Delivery" meta="Sample mail pipeline">
        <ActivityFeed items={MAIL.map((item) => ({ id: item.id, title: item.subject, detail: `${item.to} · ${item.status}` }))} />
      </CommandPanel>
    </Page>
  );
}

export function AdminSettingsPage() {
  const [flags, setFlags] = useState({ smtp: true, retention: true, reminders: false });
  const rows: Array<{ key: keyof typeof flags; label: string; detail: string }> = [
    { key: 'smtp', label: 'SMTP', detail: 'Send mail through the configured provider' },
    { key: 'retention', label: 'Retention labels', detail: 'Keep audit rows for the default window' },
    { key: 'reminders', label: 'Reminder flag', detail: 'Queue the morning reminder job' },
  ];
  return (
    <Page title="System settings" subtitle="Platform flags for mail, retention and reminders.">
      <Preview />
      <CommandPanel title="Flags" meta="Toggles last for this session only">
        {rows.map((row) => (
          <div key={row.key} className="admin-setting-row">
            <div className="admin-setting-copy">
              <strong>{row.label}</strong>
              <span>{row.detail}</span>
            </div>
            <button type="button" className="ess-btn" onClick={() => setFlags((current) => ({ ...current, [row.key]: !current[row.key] }))}>
              {flags[row.key] ? 'On' : 'Off'}
            </button>
          </div>
        ))}
      </CommandPanel>
    </Page>
  );
}

export function AdminJobsPage() {
  const healthy = JOBS.filter((job) => job.status === 'Ok').length;
  const retrying = JOBS.filter((job) => job.status === 'Retrying').length;
  return (
    <Page title="Jobs" subtitle="Scheduled reminders, accrual and exports.">
      <Preview />
      <MetricRow>
        <MetricTile label="Jobs" value={JOBS.length} />
        <MetricTile label="Healthy" value={healthy} />
        <MetricTile label="Retrying" value={retrying} hint={retrying ? 'Needs attention' : 'All clear'} />
      </MetricRow>
      <CommandPanel title="Scheduled jobs" meta="Sample runner status">
        {JOBS.map((job) => (
          <div key={job.name} className="admin-stat-row">
            <strong>{job.name}</strong>
            <span>
              <StatusChip status={job.status} /> · {job.lastRun}
            </span>
          </div>
        ))}
      </CommandPanel>
    </Page>
  );
}
