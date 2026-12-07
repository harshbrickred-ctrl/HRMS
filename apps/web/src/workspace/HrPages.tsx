import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useWorkspace } from './workspaceMock';
import { fetchHrEmployees } from './hrApi';
import { fetchReportSummary, fetchWorkflowQueues } from './reportsApi';
import { HrDocumentsPage } from './HrDocumentsPage';
import { HrEmployeesPage } from './HrEmployeesPage';
import { HrOrganizationPage } from './HrOrganizationPage';
import { HrTeamDirectoryPage } from './HrTeamDirectoryPage';
import { AdminPage, CommandPanel, MetricRow, MetricTile } from './admin';

export {
  HrDocumentsPage,
  HrEmployeesPage,
  HrOrganizationPage,
  HrTeamDirectoryPage,
};

export function HrOverviewPage() {
  const { imports } = useWorkspace();
  const [incomplete, setIncomplete] = useState(0);
  const [people, setPeople] = useState(0);

  useEffect(() => {
    void fetchHrEmployees()
      .then((rows) => {
        setPeople(rows.length);
        setIncomplete(
          rows.filter(
            (person) => !person.departmentId || !person.locationId || !person.designation.trim(),
          ).length,
        );
      })
      .catch(() => undefined);
  }, []);

  return (
    <AdminPage
      title="People"
      subtitle="Workforce snapshot and profile completeness."
      actions={
        <Link to="/hr/employees" className="ess-btn ess-btn-primary">
          Employees
        </Link>
      }
    >
      <MetricRow>
        <MetricTile label="Employees" value={people} to="/hr/employees" />
        <MetricTile label="Incomplete profiles" value={incomplete} hint="Dept, location, or title" to="/hr/employees" />
        <MetricTile label="Import rows" value={imports.length} />
      </MetricRow>
      <CommandPanel title="Queues" meta="Open work for HR">
        <div className="admin-stat-row">
          <strong>Profiles</strong>
          <span>
            {incomplete} people missing a department, location, or designation
          </span>
        </div>
        <div className="admin-stat-row">
          <strong>Imports</strong>
          <span>{imports.length === 0 ? 'No files recorded yet' : `${imports.length} recorded`}</span>
        </div>
      </CommandPanel>
    </AdminPage>
  );
}

function useReportFigures() {
  const [figures, setFigures] = useState<Array<[string, number]>>([
    ['Headcount', 0],
    ['On leave', 0],
    ['Exceptions', 0],
    ['Open tickets', 0],
  ]);
  useEffect(() => {
    fetchReportSummary()
      .then((data) => {
        setFigures([
          ['Headcount', data.headcount],
          ['On leave', data.onLeave],
          ['Exceptions', data.attendanceExceptions],
          ['Open tickets', data.openTickets],
        ]);
      })
      .catch(() => undefined);
  }, []);
  return figures;
}

export function HrWorkflowsPage() {
  const [queues, setQueues] = useState<Array<{ id: string; name: string; stuck: number; href: string }>>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetchWorkflowQueues()
      .then((data) => {
        setQueues(data.queues);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load queues.'));
  }, []);
  const stuck = queues.reduce((sum, item) => sum + item.stuck, 0);
  return (
    <AdminPage title="Workflows" subtitle="Live approval and verification queues.">
      <MetricRow>
        <MetricTile label="Queues" value={queues.length} />
        <MetricTile label="Stuck" value={stuck} hint={stuck ? 'Needs attention' : 'Clear'} />
        <MetricTile label="Clear" value={queues.filter((item) => item.stuck === 0).length} />
      </MetricRow>
      {error ? <p className="ess-alert">{error}</p> : null}
      <CommandPanel title="Live queues">
        {queues.map((item) => (
          <div key={item.id} className="admin-stat-row">
            <strong>{item.name}</strong>
            <span>
              {item.stuck} stuck ·{' '}
              <Link to={item.href} className="ess-btn ess-btn-ghost">
                Open
              </Link>
            </span>
          </div>
        ))}
      </CommandPanel>
    </AdminPage>
  );
}

export function HrReportsPage() {
  const figures = useReportFigures();
  return (
    <AdminPage title="HR reports" subtitle="Operational figures for this month.">
      <MetricRow>
        {figures.map(([label, value]) => (
          <MetricTile key={label} label={label} value={value} />
        ))}
      </MetricRow>
      <CommandPanel title="This month">
        {figures.map(([label, value]) => (
          <div key={label} className="admin-stat-row">
            <strong>{label}</strong>
            <span>{value}</span>
          </div>
        ))}
      </CommandPanel>
    </AdminPage>
  );
}
