import { Link } from 'react-router-dom';
import { CommandPanel, MetricRow, MetricTile } from '../../workspace/admin';
import { fetchReportSummary, fetchWorkflowQueues } from '../api/reportsApi';
import { Alert, Empty, Page, Stats, useLoad } from '../kit';
import { adminHref } from './adminHref';

export function AdminReportsPage() {
  const summary = useLoad(fetchReportSummary);
  const queues = useLoad(fetchWorkflowQueues);
  const figures = summary.data;
  const period = figures ? `${figures.year}-${String(figures.month).padStart(2, '0')}` : '';

  return (
    <Page title="Reports" subtitle={period ? `Organization figures for ${period}.` : 'Organization figures.'}>
      <Alert error={summary.error ?? queues.error} />
      <MetricRow>
        <MetricTile label="Headcount" value={figures?.headcount ?? '-'} to="/admin/employees" />
        <MetricTile label="On leave" value={figures?.onLeave ?? '-'} to="/admin/leave" />
        <MetricTile label="Pending leave" value={figures?.pendingLeave ?? '-'} to="/admin/leave" />
        <MetricTile label="Pending corrections" value={figures?.pendingCorrections ?? '-'} to="/admin/attendance" />
        <MetricTile label="Unmatched punches" value={figures?.unmatchedPunches ?? '-'} to="/admin/attendance" />
        <MetricTile label="Attendance exceptions" value={figures?.attendanceExceptions ?? '-'} to="/admin/attendance" />
        <MetricTile label="Open asset tickets" value={figures?.openTickets ?? '-'} to="/admin/assets" />
      </MetricRow>
      <CommandPanel title="Detailed reports">
        <Stats items={[['Leave', 'Register, balances, utilisation, LOP'], ['Assets', 'Register and maintenance']]} />
        <p className="la-note">
          Leave reports (including loss-of-pay days for payroll) are under{' '}
          <Link to="/admin/leave?tab=reports">Leave Admin</Link>. Asset reports are under{' '}
          <Link to="/admin/assets?tab=reports">Assets</Link>.
        </p>
      </CommandPanel>
      <CommandPanel title="Workflow queues" meta="Work that is waiting on someone">
        {queues.data?.queues.length ? (
          <ul className="admin-feed">
            {queues.data.queues.map((queue) => (
              <li key={queue.id} className="admin-feed-item">
                <p className="admin-feed-title">
                  <Link to={adminHref(queue.href)}>{queue.name}</Link>
                </p>
                <p className="admin-feed-detail">{queue.stuck === 0 ? 'Clear' : `${queue.stuck} waiting`}</p>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No queues to show.</Empty>
        )}
      </CommandPanel>
    </Page>
  );
}

export function AdminWorkflowsPage() {
  const queues = useLoad(fetchWorkflowQueues);
  const rows = queues.data?.queues ?? [];
  return (
    <Page title="Workflows" subtitle="Approval queues across leave, attendance and documents.">
      <Alert error={queues.error} />
      <MetricRow>
        {rows.map((queue) => (
          <MetricTile
            key={queue.id}
            label={queue.name}
            value={queue.stuck}
            hint={queue.stuck === 0 ? 'Clear' : 'Waiting'}
            to={adminHref(queue.href)}
          />
        ))}
      </MetricRow>
      {!queues.loading && rows.length === 0 ? <Empty>No workflow queues.</Empty> : null}
    </Page>
  );
}
