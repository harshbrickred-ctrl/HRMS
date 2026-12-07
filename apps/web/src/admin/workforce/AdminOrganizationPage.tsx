import { useState, type FormEvent } from 'react';
import { showToast } from '../../ui/toast';
import {
  createDepartment,
  createJobMaster,
  createLocation,
  createTeam,
  deleteDepartment,
  deleteJobMaster,
  deleteLocation,
  deleteTeam,
  fetchHrEmployees,
  fetchHrOrg,
  renameDepartment,
  renameJobMaster,
  renameLocation,
  updateTeam,
  type HrEmployee,
  type HrNamed,
  type HrTeam,
} from '../api/workforceApi';
import { Alert, Empty, Loading, Page, Panel, Tabs, messageOf, useLoad } from '../kit';

type Kind = 'departments' | 'locations' | 'teams' | 'grades' | 'levels' | 'designations' | 'employment-types';

const TABS: ReadonlyArray<{ id: Kind; label: string; singular: string }> = [
  { id: 'departments', label: 'Departments', singular: 'department' },
  { id: 'locations', label: 'Locations', singular: 'location' },
  { id: 'teams', label: 'Teams', singular: 'team' },
  { id: 'grades', label: 'Grades', singular: 'grade' },
  { id: 'levels', label: 'Levels', singular: 'level' },
  { id: 'designations', label: 'Designations', singular: 'designation' },
  { id: 'employment-types', label: 'Employment types', singular: 'employment type' },
];

type JobKind = 'grades' | 'levels' | 'designations' | 'employment-types';

function create(kind: Kind, name: string) {
  if (kind === 'departments') return createDepartment(name);
  if (kind === 'locations') return createLocation(name);
  return createJobMaster(kind as JobKind, name);
}

function rename(kind: Kind, id: string, name: string) {
  if (kind === 'departments') return renameDepartment(id, name);
  if (kind === 'locations') return renameLocation(id, name);
  return renameJobMaster(kind as JobKind, id, name);
}

function remove(kind: Kind, id: string) {
  if (kind === 'departments') return deleteDepartment(id);
  if (kind === 'locations') return deleteLocation(id);
  return deleteJobMaster(kind as JobKind, id);
}

function NamedList({ kind, singular, rows, onChanged }: { kind: Kind; singular: string; rows: HrNamed[]; onChanged: () => void }) {
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function guard(task: () => Promise<unknown>, done: string) {
    setBusy(true);
    setError(null);
    try {
      await task();
      showToast(done);
      onChanged();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title={`${singular[0].toUpperCase()}${singular.slice(1)}s`} note={`${rows.length} in the company`}>
      <form
        className="la-filters"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          if (!name.trim()) return;
          void guard(async () => {
            await create(kind, name.trim());
            setName('');
          }, `${singular} added.`);
        }}
      >
        <input className="la-input" placeholder={`New ${singular}`} aria-label={`New ${singular}`} value={name} onChange={(e) => setName(e.target.value)} />
        <button type="submit" className="ess-btn ess-btn-primary" disabled={busy || !name.trim()}>
          Add
        </button>
      </form>
      <Alert error={error} />
      {rows.length === 0 ? <Empty>Nothing here yet.</Empty> : null}
      <div className="la-table-wrap">
        <table className="la-table">
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>
                  {editing === row.id ? (
                    <input className="la-input" aria-label="Name" value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus />
                  ) : (
                    row.name
                  )}
                </td>
                <td>
                  <div className="la-actions">
                    {editing === row.id ? (
                      <>
                        <button
                          type="button"
                          className="ess-btn ess-btn-primary"
                          disabled={busy || !draft.trim()}
                          onClick={() =>
                            void guard(async () => {
                              await rename(kind, row.id, draft.trim());
                              setEditing(null);
                            }, 'Renamed.')
                          }
                        >
                          Save
                        </button>
                        <button type="button" className="ess-btn" onClick={() => setEditing(null)}>
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="ess-btn"
                          onClick={() => {
                            setEditing(row.id);
                            setDraft(row.name);
                          }}
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          className="ess-btn ess-btn-danger"
                          disabled={busy}
                          onClick={() => {
                            if (window.confirm(`Delete ${row.name}?`)) void guard(() => remove(kind, row.id), `${singular} deleted.`);
                          }}
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function TeamList({ teams, departments, people, onChanged }: { teams: HrTeam[]; departments: HrNamed[]; people: HrEmployee[]; onChanged: () => void }) {
  const [name, setName] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function guard(task: () => Promise<unknown>, done: string) {
    setBusy(true);
    setError(null);
    try {
      await task();
      showToast(done);
      onChanged();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Teams" note="Each team belongs to a department and can have a manager.">
      <form
        className="la-filters"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void guard(async () => {
            await createTeam({ name: name.trim(), departmentId });
            setName('');
          }, 'Team added.');
        }}
      >
        <input className="la-input" placeholder="New team" aria-label="New team" value={name} onChange={(e) => setName(e.target.value)} />
        <select className="la-input" aria-label="Department" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
          <option value="">Department</option>
          {departments.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </select>
        <button type="submit" className="ess-btn ess-btn-primary" disabled={busy || !name.trim() || !departmentId}>
          Add
        </button>
      </form>
      <Alert error={error} />
      {teams.length === 0 ? <Empty>No teams yet.</Empty> : null}
      <div className="la-table-wrap">
        <table className="la-table">
          <thead>
            <tr>
              <th>Team</th>
              <th>Department</th>
              <th>Manager</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {teams.map((team) => (
              <tr key={team.id}>
                <td>{team.name}</td>
                <td>{team.departmentName}</td>
                <td>
                  <select
                    className="la-input"
                    aria-label={`Manager of ${team.name}`}
                    value={team.managerId ?? ''}
                    disabled={busy}
                    onChange={(e) => void guard(() => updateTeam(team.id, { managerId: e.target.value || null }), 'Manager updated.')}
                  >
                    <option value="">No manager</option>
                    {people.map((person) => (
                      <option key={person.id} value={person.id}>
                        {`${person.firstName} ${person.lastName}`.trim()}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <button
                    type="button"
                    className="ess-btn ess-btn-danger"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm(`Delete ${team.name}?`)) void guard(() => deleteTeam(team.id), 'Team deleted.');
                    }}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

export function AdminOrganizationPage() {
  const org = useLoad(fetchHrOrg);
  const people = useLoad(fetchHrEmployees);
  const [tab, setTab] = useState<Kind>('departments');
  const data = org.data;

  const rows: Record<Exclude<Kind, 'teams'>, HrNamed[]> | null = data
    ? {
        departments: data.departments,
        locations: data.locations,
        grades: data.grades,
        levels: data.levels,
        designations: data.designations,
        'employment-types': data.employmentTypes,
      }
    : null;

  return (
    <Page title="Organization" subtitle="Departments, locations, teams and the job masters used on every employee record.">
      <Tabs tabs={TABS} value={tab} onChange={setTab} label="Organization sections" />
      <Alert error={org.error} />
      {!data || !rows ? <Loading what="organization" /> : null}
      {data && rows && tab === 'teams' ? (
        <TeamList teams={data.teams} departments={data.departments} people={people.data ?? []} onChanged={() => void org.reload()} />
      ) : null}
      {data && rows && tab !== 'teams' ? (
        <NamedList
          key={tab}
          kind={tab}
          singular={TABS.find((item) => item.id === tab)?.singular ?? ''}
          rows={rows[tab]}
          onChanged={() => void org.reload()}
        />
      ) : null}
    </Page>
  );
}
