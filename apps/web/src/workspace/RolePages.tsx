import { useEffect, useState, type FormEvent } from 'react';
import { showToast } from '../ui/toast';
import { decideCorrection, fetchTeamAttendance } from './attendanceApi';
import { decideLeaveRequest, fetchTeamLeave, leaveDecisionToast } from './leaveApi';
import { RejectLeaveButton } from './RejectLeaveButton';
import { fetchReportSummary } from './reportsApi';
import { Link } from 'react-router-dom';
import { StatusChip } from '../ess/components/StatusChip';
import { useAuth } from '../auth/AuthContext';
import { fetchDirectory, type DirectoryPerson } from './hrApi';
import { AdminPage, CommandPanel, MetricRow, MetricTile } from './admin';
import { HrAttendanceAdminPage } from './HrAttendanceAdminPage';
import { useWorkspace } from './workspaceMock';

export { HrAttendanceAdminPage };
export {
  HrOverviewPage,
  HrEmployeesPage,
  HrOrganizationPage,
  HrTeamDirectoryPage,
  HrDocumentsPage,
  HrWorkflowsPage,
  HrReportsPage,
} from './HrPages';


function Insights({
  items,
  active,
  onSelect,
}: {
  items: Array<[string, string | number]>;
  active?: string;
  onSelect?: (label: string) => void;
}) {
  return (
    <div className="ess-insights">
      {items.map(([label, value]) =>
        onSelect ? (
          <button
            key={label}
            type="button"
            className={`ess-panel ess-insight${active === label ? ' is-active' : ''}`}
            aria-pressed={active === label}
            onClick={() => onSelect(label)}
          >
            <p className="ess-muted">{label}</p>
            <p className="ess-insight-value">{value}</p>
          </button>
        ) : (
          <article key={label} className="ess-panel ess-insight">
            <p className="ess-muted">{label}</p>
            <p className="ess-insight-value">{value}</p>
          </article>
        ),
      )}
    </div>
  );
}

function useReportFigures() {
  const [figures, setFigures] = useState<Array<[string, number]>>([
    ['Headcount', 0],
    ['On leave', 0],
    ['Exceptions', 0],
    ['Awaiting approval', 0],
  ]);
  useEffect(() => {
    fetchReportSummary()
      .then((data) => {
        setFigures([
          ['Headcount', data.headcount],
          ['On leave', data.onLeave],
          ['Exceptions', data.attendanceExceptions],
          ['Awaiting approval', data.pendingLeave + data.pendingCorrections],
        ]);
      })
      .catch(() => undefined);
  }, []);
  return figures;
}

export function ManagerOverviewPage() {
  const { myPending, onLeave, exceptions } = useWorkspace();
  return (
    <div className="ess-section-stack">
      <Insights
        items={[
          ['Pending approvals', myPending.length],
          ['On leave', onLeave],
          ['Exceptions', exceptions.length],
        ]}
      />
      <section className="ess-panel">
        <h2>Needs a decision</h2>
        <ul className="ess-list">
          {myPending.map((item) => (
            <li key={item.id} className="ess-list-item">
              <div className="ess-leave-request-head">
                <strong>{item.person}</strong>
                <StatusChip status={item.kind} />
              </div>
              <span className="ess-muted">{item.summary}</span>
            </li>
          ))}
        </ul>
        <Link to="/manager/inbox" className="ess-btn ess-btn-primary">
          Open inbox
        </Link>
      </section>
    </div>
  );
}

export function ManagerInboxPage() {
  const [leaveItems, setLeaveItems] = useState<
    Array<{
      id: string;
      type: string;
      startDate: string;
      endDate: string;
      days: number;
      reason: string;
      status: string;
      person?: { name: string } | null;
    }>
  >([]);
  const [corrections, setCorrections] = useState<
    Array<{ id: string; date: string; reason: string; status: string; person?: { name: string } | null }>
  >([]);
  const [error, setError] = useState<string | null>(null);

  function load() {
    const now = new Date();
    Promise.all([fetchTeamLeave(), fetchTeamAttendance(now.getFullYear(), now.getMonth() + 1)])
      .then(([leave, attendance]) => {
        setLeaveItems(leave.requests);
        setCorrections(attendance.corrections);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load inbox.'));
  }

  useEffect(() => {
    load();
  }, []);

  async function onLeave(id: string, status: 'Approved' | 'Rejected', note?: string) {
    try {
      const saved = await decideLeaveRequest(id, status, note);
      const toast = leaveDecisionToast(saved.status === 'Rejected' || status === 'Rejected' ? 'Rejected' : saved.status);
      showToast(toast.message, toast.tone);
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not decide leave.');
    }
  }

  async function onCorrection(id: string, status: 'Approved' | 'Rejected') {
    try {
      await decideCorrection(id, status);
      showToast(status === 'Approved' ? 'Correction approved.' : 'Correction rejected.');
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not decide correction.');
    }
  }

  const pendingLeave = leaveItems.filter((item) => item.status === 'Pending');
  const pendingCorrections = corrections.filter((item) => item.status === 'Pending');

  return (
    <div className="ess-section-stack">
      {error ? <p className="ess-alert">{error}</p> : null}
      <section className="ess-panel">
        <h2>Approvals</h2>
        {pendingLeave.length === 0 && pendingCorrections.length === 0 ? (
          <p className="ess-empty">Nothing is waiting for you.</p>
        ) : null}
        <ul className="ess-list">
          {pendingLeave.map((item) => (
            <li key={`leave-${item.id}`} className="ess-list-item">
              <div className="ess-leave-request-head">
                <strong>
                  {item.person?.name ?? 'Employee'} · Leave
                </strong>
                <StatusChip status={item.status} />
              </div>
              <span className="ess-muted">
                {item.type} · {item.startDate}
                {item.endDate !== item.startDate ? ` – ${item.endDate}` : ''} · {item.days} day(s) · {item.reason}
              </span>
              <div className="ess-actions">
                <button type="button" className="ess-btn ess-btn-primary" onClick={() => void onLeave(item.id, 'Approved')}>
                  Approve
                </button>
                <RejectLeaveButton onReject={(note) => void onLeave(item.id, 'Rejected', note)} />
              </div>
            </li>
          ))}
          {pendingCorrections.map((item) => (
            <li key={`att-${item.id}`} className="ess-list-item">
              <div className="ess-leave-request-head">
                <strong>
                  {item.person?.name ?? 'Employee'} · Attendance
                </strong>
                <StatusChip status={item.status} />
              </div>
              <span className="ess-muted">
                {item.date} · {item.reason}
              </span>
              <div className="ess-actions">
                <button type="button" className="ess-btn ess-btn-primary" onClick={() => void onCorrection(item.id, 'Approved')}>
                  Approve
                </button>
                <button type="button" className="ess-btn ess-btn-danger" onClick={() => void onCorrection(item.id, 'Rejected')}>
                  Reject
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function TeamLeavePage() {
  const [requests, setRequests] = useState<
    Array<{
      id: string;
      type: string;
      startDate: string;
      endDate: string;
      days: number;
      reason: string;
      status: string;
      person?: { name: string } | null;
    }>
  >([]);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'Pending' | 'Approved'>('Pending');

  function load() {
    fetchTeamLeave()
      .then((data) => {
        setRequests(data.requests);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load team leave.'));
  }

  useEffect(() => {
    load();
  }, []);

  async function onDecide(id: string, status: 'Approved' | 'Rejected', note?: string) {
    try {
      const saved = await decideLeaveRequest(id, status, note);
      const toast = leaveDecisionToast(saved.status === 'Rejected' || status === 'Rejected' ? 'Rejected' : saved.status);
      showToast(toast.message, toast.tone);
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not decide leave.');
    }
  }

  const visible = requests.filter((item) => item.status === tab);

  return (
    <div className="ess-section-stack">
      <div className="ess-insights">
        {(['Pending', 'Approved'] as const).map((label) => (
          <button
            key={label}
            type="button"
            className={tab === label ? 'ess-panel ess-insight is-active' : 'ess-panel ess-insight'}
            onClick={() => setTab(label)}
          >
            <p className="ess-muted">{label}</p>
            <p className="ess-insight-value">
              {requests.filter((item) => item.status === label).length}
            </p>
          </button>
        ))}
      </div>
      {error ? <p className="ess-alert">{error}</p> : null}
      <section className="ess-panel">
        <h2>Team leave</h2>
        {visible.length === 0 ? <p className="ess-empty">No {tab.toLowerCase()} team leave.</p> : null}
        <ul className="ess-list">
          {visible.map((item) => (
            <li key={item.id} className="ess-list-item">
              <div className="ess-leave-request-head">
                <strong>{item.person?.name ?? 'Employee'}</strong>
                <StatusChip status={item.status} />
              </div>
              <span className="ess-muted">
                {item.type} · {item.startDate}
                {item.endDate !== item.startDate ? ` – ${item.endDate}` : ''} · {item.days} day(s) · {item.reason}
              </span>
              {item.status === 'Pending' ? (
                <div className="ess-actions">
                  <button type="button" className="ess-btn ess-btn-primary" onClick={() => void onDecide(item.id, 'Approved')}>
                    Approve
                  </button>
                  <RejectLeaveButton onReject={(note) => void onDecide(item.id, 'Rejected', note)} />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function TeamAttendancePage() {
  const today = new Date();
  const [year] = useState(today.getFullYear());
  const [month] = useState(today.getMonth() + 1);
  const [exceptions, setExceptions] = useState<
    Array<{ date: string; status: string; person: { name: string } | null; checkIn: string | null; checkOut: string | null }>
  >([]);
  const [requests, setRequests] = useState<
    Array<{ id: string; date: string; status: string; reason: string; person?: { name: string } | null }>
  >([]);
  const [error, setError] = useState<string | null>(null);

  function load() {
    fetchTeamAttendance(year, month)
      .then((data) => {
        setExceptions(data.exceptions);
        setRequests(data.corrections);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load team attendance.'));
  }

  useEffect(() => {
    load();
  }, [month, year]);

  async function onDecide(id: string, status: 'Approved' | 'Rejected') {
    try {
      await decideCorrection(id, status);
      showToast(status === 'Approved' ? 'Correction approved.' : 'Correction rejected.');
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not decide this correction.');
    }
  }

  const absences = exceptions.filter((item) => item.status === 'absent').length;
  return (
    <div className="ess-section-stack">
      <Insights
        items={[
          ['Exceptions', exceptions.length],
          ['Corrections', requests.filter((item) => item.status === 'Pending').length],
          ['Absences', absences],
        ]}
      />
      {error ? <p className="ess-alert">{error}</p> : null}
      <section className="ess-panel">
        <h2>Team attendance</h2>
        {exceptions.length === 0 && requests.length === 0 ? (
          <p className="ess-empty">No attendance items for your team.</p>
        ) : null}
        <ul className="ess-list">
          {requests.map((item) => (
            <li key={item.id} className="ess-list-item">
              <div className="ess-leave-request-head">
                <strong>{item.person?.name ?? 'Employee'}</strong>
                <StatusChip status={item.status} />
              </div>
              <span className="ess-muted">
                {item.date} · {item.reason}
              </span>
              {item.status === 'Pending' ? (
                <div className="ess-actions">
                  <button type="button" className="ess-btn ess-btn-primary" onClick={() => void onDecide(item.id, 'Approved')}>
                    Approve
                  </button>
                  <button type="button" className="ess-btn" onClick={() => void onDecide(item.id, 'Rejected')}>
                    Reject
                  </button>
                </div>
              ) : null}
            </li>
          ))}
          {exceptions.map((item) => (
            <li key={`${item.person?.name ?? 'x'}-${item.date}`} className="ess-list-item">
              <strong>{item.person?.name ?? 'Employee'}</strong>
              <span className="ess-list-meta">
                <span>{item.date}</span>
                <span>{item.status}</span>
                <span>
                  {item.checkIn ?? '—'} → {item.checkOut ?? '—'}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function personName(person: DirectoryPerson) {
  return `${person.firstName} ${person.lastName}`.trim();
}

type DirectoryView = 'Direct reports' | 'Departments' | 'Locations';

export function TeamDirectoryPage({ scope = 'team' }: { scope?: 'team' | 'company' }) {
  const { user } = useAuth();
  const [people, setPeople] = useState<DirectoryPerson[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<DirectoryView>('Direct reports');

  useEffect(() => {
    fetchDirectory()
      .then((rows) => {
        setPeople(rows);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load the directory.'))
      .finally(() => setLoading(false));
  }, []);

  const me = people.find((person) => person.email.toLowerCase() === user?.email?.toLowerCase());
  const visible = scope === 'company' ? people : people.filter((person) => me && person.managerId === me.id);
  const reports = visible.filter((person) => person.managerId);
  const departmentRows = groupDirectory(visible, (person) => person.departmentName || 'Unassigned');
  const locationRows = groupDirectory(visible, (person) => person.locationName || 'Unassigned');

  return (
    <div className="ess-section-stack">
      <Insights
        active={view}
        onSelect={(label) => setView(label as DirectoryView)}
        items={[
          ['Direct reports', reports.length],
          ['Departments', departmentRows.filter((row) => row.name !== 'Unassigned').length],
          ['Locations', locationRows.filter((row) => row.name !== 'Unassigned').length],
        ]}
      />
      <section className="ess-panel">
        {error ? <p className="ess-alert">{error}</p> : null}
        {loading ? <p className="ess-empty">Loading the directory…</p> : null}
        {!loading && !error && visible.length === 0 ? (
          <p className="ess-empty">
            {scope === 'company' ? 'No employees in the directory yet.' : 'Nobody reports to you yet.'}
          </p>
        ) : null}
        {!loading && visible.length > 0 && view === 'Direct reports' ? (
          reports.length === 0 ? (
            <p className="ess-empty">No one has a manager yet.</p>
          ) : (
            <DirectoryTable
              columns={['Employee', 'Reports to', 'Department', 'Location']}
              rows={reports.map((person) => [
                personLabel(person),
                person.managerName || '—',
                person.departmentName || '—',
                person.locationName || '—',
              ])}
            />
          )
        ) : null}
        {!loading && visible.length > 0 && view === 'Departments' ? (
          <DirectoryTable
            columns={['Department', 'Employees', 'People', 'Locations']}
            rows={departmentRows.map((row) => [
              row.name,
              String(row.people.length),
              row.people.map(personName).join(', '),
              uniqueNames(row.people.map((person) => person.locationName)),
            ])}
          />
        ) : null}
        {!loading && visible.length > 0 && view === 'Locations' ? (
          <DirectoryTable
            columns={['Location', 'Employees', 'People', 'Departments']}
            rows={locationRows.map((row) => [
              row.name,
              String(row.people.length),
              row.people.map(personName).join(', '),
              uniqueNames(row.people.map((person) => person.departmentName)),
            ])}
          />
        ) : null}
      </section>
    </div>
  );
}

function personLabel(person: DirectoryPerson) {
  return `${personName(person)} · ${person.employeeCode}`;
}

function uniqueNames(values: Array<string | null>) {
  const names = [...new Set(values.filter((value): value is string => Boolean(value)))];
  return names.length ? names.join(', ') : '—';
}

function groupDirectory(people: DirectoryPerson[], labelOf: (person: DirectoryPerson) => string) {
  const groups = new Map<string, DirectoryPerson[]>();
  for (const person of people) {
    const label = labelOf(person);
    groups.set(label, [...(groups.get(label) ?? []), person]);
  }
  return [...groups.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([name, members]) => ({ name, people: members }));
}

function DirectoryTable({ columns, rows }: { columns: string[]; rows: string[][] }) {
  return (
    <div className="ess-table-wrap">
      <table className="ess-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${row[0]}-${index}`}>
              {row.map((cell, cellIndex) => (
                <td key={columns[cellIndex]}>{cellIndex === 0 ? <strong>{cell}</strong> : cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function HrMigrationPage() {
  const { imports, addImport } = useWorkspace();
  const [name, setName] = useState('greytHR-employees.csv');

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    addImport(name.trim());
    showToast('Import recorded.');
  }

  return (
    <div className="ess-section-stack">
      <Insights
        items={[
          ['Recorded', imports.length],
          ['Source', 'CSV'],
          ['Last file', imports[0]?.name ?? '—'],
        ]}
      />
      <div className="ess-att-split">
        <section className="ess-panel">
          <h2>Record an import</h2>
          <form className="ess-form" onSubmit={onSubmit}>
            <div className="ess-field">
              <label htmlFor="import-name">File name</label>
              <input id="import-name" value={name} onChange={(event) => setName(event.target.value)} required />
            </div>
            <button type="submit" className="ess-btn ess-btn-primary">
              Append import
            </button>
          </form>
        </section>
        <section className="ess-panel">
          <h2>History</h2>
          {imports.length === 0 ? (
            <p className="ess-empty">Nothing recorded yet.</p>
          ) : (
            <ul className="ess-list">
              {imports.map((row) => (
                <li key={row.id} className="ess-list-item">
                  <strong>{row.name}</strong>
                  <span className="ess-muted">{row.at}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

export function LeadershipOverviewPage() {
  const figures = useReportFigures();
  return (
    <AdminPage
      title="Leadership overview"
      subtitle="Read-only organization signals."
    >
      <MetricRow>
        <MetricTile label={figures[0][0]} value={figures[0][1]} to="/exec/reports" />
        <MetricTile label={figures[1][0]} value={figures[1][1]} to="/exec/reports" />
        <MetricTile label={figures[2][0]} value={figures[2][1]} to="/exec/reports" />
        <MetricTile label={figures[3][0]} value={figures[3][1]} hint="Read only" to="/exec/reports" />
      </MetricRow>
    </AdminPage>
  );
}

export function LeadershipReportsPage() {
  const figures = useReportFigures();
  return (
    <AdminPage title="Reports" subtitle="Organization-wide operational figures.">
      <CommandPanel title="Org figures" meta="From reports/summary">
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
