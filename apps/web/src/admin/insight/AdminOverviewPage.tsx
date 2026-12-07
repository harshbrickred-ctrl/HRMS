import { Link } from 'react-router-dom';
import { CommandPanel, MetricRow, MetricTile, ModuleCard, ModuleGrid } from '../../workspace/admin';
import { fetchReportSummary, fetchWorkflowQueues } from '../api/reportsApi';
import { fetchAudit } from '../audit/auditApi';
import { Alert, Empty, Page, formatDateTime, useLoad } from '../kit';
import { adminHref } from './adminHref';

export function AdminOverviewPage() {
  const summary = useLoad(fetchReportSummary);
  const queues = useLoad(fetchWorkflowQueues);
  const audit = useLoad(() => fetchAudit({ limit: '8' }));
  const figures = summary.data;

  return (
    <Page
      title="Organization overview"
      subtitle="Workforce, access and platform health for governance."
      actions={
        <Link to="/admin/employees" className="ess-btn ess-btn-primary">
          Employees
        </Link>
      }
    >
      <Alert error={summary.error} />
      <MetricRow>
        <MetricTile label="Headcount" value={figures?.headcount ?? '-'} hint="Active employees" to="/admin/employees" />
        <MetricTile label="On leave today" value={figures?.onLeave ?? '-'} hint="Approved leave" to="/admin/leave" />
        <MetricTile label="Leave waiting" value={figures?.pendingLeave ?? '-'} hint="Needs a decision" to="/admin/leave" />
        <MetricTile
          label="Attendance to fix"
          value={(figures?.pendingCorrections ?? 0) + (figures?.unmatchedPunches ?? 0) || '0'}
          hint="Corrections and unmatched punches"
          to="/admin/attendance"
        />
        <MetricTile label="Open asset tickets" value={figures?.openTickets ?? '-'} hint="Asset issues and requests" to="/admin/assets" />
      </MetricRow>

      <div className="admin-ops">
        <CommandPanel title="Stuck work" meta="Queues that need someone to act">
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
            <Empty>Nothing is stuck.</Empty>
          )}
        </CommandPanel>

        <CommandPanel
          title="Recent activity"
          meta="Latest audit events"
          actions={
            <Link to="/admin/audit" className="ess-btn ess-btn-ghost">
              Open audit log
            </Link>
          }
        >
          {audit.data?.events.length ? (
            <ul className="admin-feed">
              {audit.data.events.map((event) => (
                <li key={event.id} className="admin-feed-item">
                  <p className="admin-feed-title">
                    {event.action} <small>{event.entityType}</small>
                  </p>
                  <p className="admin-feed-time">{formatDateTime(event.at)}</p>
                  <p className="admin-feed-detail">{event.actor?.email ?? 'System'}</p>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No activity recorded yet.</Empty>
          )}
        </CommandPanel>
      </div>

      <CommandPanel title="Modules">
        <ModuleGrid>
          <ModuleCard to="/admin/employees" label="Employees" detail="Profiles, jobs, access and documents" />
          <ModuleCard to="/admin/organization" label="Organization" detail="Departments, teams and job masters" />
          <ModuleCard to="/admin/leave" label="Leave Admin" detail="Types, policies, holidays, reports" />
          <ModuleCard to="/admin/attendance" label="Attendance" detail="Shifts, devices and the register" />
          <ModuleCard to="/admin/payroll" label="Payroll" detail="Salary, payslips and payouts" />
          <ModuleCard to="/admin/assets" label="Assets" detail="Register, requests and maintenance" />
          <ModuleCard to="/admin/documents" label="Documents" detail="Employee files and payslips" />
          <ModuleCard to="/admin/alumni" label="Alumni" detail="Former employees and programs" />
          <ModuleCard to="/admin/roles" label="Users and roles" detail="Access control" />
          <ModuleCard to="/admin/audit" label="Audit log" detail="Security and change history" />
        </ModuleGrid>
      </CommandPanel>
    </Page>
  );
}
