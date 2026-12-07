import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { EmployeePhoto } from '../ess/components/EmployeePhoto';
import {
  type HrEmployee,
  type HrNamed,
  type HrTeam,
} from './hrApi';
import { useWorkforceApi, useWorkforcePaths } from './workforceClient';
import { showToast } from '../ui/toast';
import './hr-team-directory.css';

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong';
}

function fullName(person: { firstName: string; lastName: string }) {
  return `${person.firstName} ${person.lastName}`.trim();
}

function peopleLabel(count: number) {
  return count === 1 ? '1 person' : `${count} people`;
}

export function HrTeamDirectoryPage() {
  const { fetchHrOrg, fetchHrEmployees, updateHrEmployee, updateTeam, deleteTeam } =
    useWorkforceApi();
  const paths = useWorkforcePaths();
  const [departments, setDepartments] = useState<HrNamed[]>([]);
  const [teams, setTeams] = useState<HrTeam[]>([]);
  const [employees, setEmployees] = useState<HrEmployee[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [departmentId, setDepartmentId] = useState<string>('all');
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [draftName, setDraftName] = useState('');
  const [draftDepartmentId, setDraftDepartmentId] = useState('');
  const [draftManagerId, setDraftManagerId] = useState('');
  const [editing, setEditing] = useState(false);

  async function reload() {
    const [org, people] = await Promise.all([fetchHrOrg(), fetchHrEmployees()]);
    const nextDepartments = [...org.departments].sort((a, b) => a.name.localeCompare(b.name));
    const nextTeams = [...org.teams].sort((a, b) =>
      `${a.departmentName} ${a.name}`.localeCompare(`${b.departmentName} ${b.name}`),
    );
    setDepartments(nextDepartments);
    setTeams(nextTeams);
    setEmployees(people);
    setDepartmentId((current) =>
      current === 'all' || nextDepartments.some((item) => item.id === current) ? current : 'all',
    );
    setSelectedTeamId((current) =>
      current && nextTeams.some((item) => item.id === current) ? current : (nextTeams[0]?.id ?? null),
    );
    setDraftDepartmentId((current) => current || nextDepartments[0]?.id || '');
    setReady(true);
  }

  useEffect(() => {
    void reload().catch((err) => setError(messageOf(err)));
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      showToast('Saved.');
      return true;
    } catch (err) {
      setError(messageOf(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const teamCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const person of employees) {
      if (!person.teamId) continue;
      map.set(person.teamId, (map.get(person.teamId) ?? 0) + 1);
    }
    return map;
  }, [employees]);

  const departmentTeamCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const team of teams) {
      map.set(team.departmentId, (map.get(team.departmentId) ?? 0) + 1);
    }
    return map;
  }, [teams]);

  const visibleTeams = useMemo(() => {
    const q = query.trim().toLowerCase();
    return teams.filter((team) => {
      if (departmentId !== 'all' && team.departmentId !== departmentId) return false;
      if (!q) return true;
      return `${team.name} ${team.departmentName} ${team.managerName ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [departmentId, query, teams]);

  const selectedTeam = teams.find((team) => team.id === selectedTeamId) ?? null;

  useEffect(() => {
    if (selectedTeamId && visibleTeams.some((team) => team.id === selectedTeamId)) return;
    setSelectedTeamId(visibleTeams[0]?.id ?? null);
    setEditing(false);
  }, [selectedTeamId, visibleTeams]);

  const members = employees
    .filter((person) => person.teamId === selectedTeam?.id)
    .sort((a, b) => {
      const managerId = selectedTeam?.managerId;
      if (managerId) {
        if (a.id === managerId) return -1;
        if (b.id === managerId) return 1;
      }
      return fullName(a).localeCompare(fullName(b));
    });

  const unassigned = employees
    .filter(
      (person) =>
        selectedTeam &&
        person.departmentId === selectedTeam.departmentId &&
        person.teamId !== selectedTeam.id,
    )
    .sort((a, b) => fullName(a).localeCompare(fullName(b)));

  const managers = employees.filter((person) =>
    (person.roles ?? []).some((role) => role === 'MGR' || role === 'MANAGER'),
  );

  if (!ready) {
    return <p className="hr-td-empty">{error ?? 'Loading team directory…'}</p>;
  }

  return (
    <div className="hr-td">
      <div className="hr-td-bar">
        <div>
          <h1>Team Directory</h1>
          <p>
            {teams.length} teams across {departments.length} departments. Manage members and team
            details here. Create teams in Organization.
          </p>
        </div>
        <Link className="ess-btn" to={paths.organization}>
          Create team in Organization
        </Link>
      </div>
      {error ? (
        <p className="hr-td-alert" role="alert">
          {error}
        </p>
      ) : null}

      <div className="hr-td-workspace">
        <aside className="hr-td-rail">
          <h2>Departments</h2>
          <button
            type="button"
            className={`hr-td-dept${departmentId === 'all' ? ' is-selected' : ''}`}
            onClick={() => setDepartmentId('all')}
          >
            <strong>All departments</strong>
            <span>{teams.length}</span>
          </button>
          {departments.map((department) => (
            <button
              key={department.id}
              type="button"
              className={`hr-td-dept${departmentId === department.id ? ' is-selected' : ''}`}
              onClick={() => setDepartmentId(department.id)}
            >
              <strong>{department.name}</strong>
              <span>{departmentTeamCounts.get(department.id) ?? 0}</span>
            </button>
          ))}
        </aside>

        <section className="hr-td-list">
          <div className="hr-td-list-head">
            <h2>Teams</h2>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search teams"
              aria-label="Search teams"
            />
          </div>
          {visibleTeams.length === 0 ? (
            <p className="hr-td-empty">No teams in this view yet.</p>
          ) : (
            <ul>
              {visibleTeams.map((team) => (
                <li key={team.id}>
                  <button
                    type="button"
                    className={`hr-td-team${selectedTeamId === team.id ? ' is-selected' : ''}`}
                    onClick={() => {
                      setSelectedTeamId(team.id);
                      setEditing(false);
                    }}
                  >
                    <strong>{team.name}</strong>
                    <span>
                      {team.departmentName} · {team.managerName ?? 'No manager'} ·{' '}
                      {peopleLabel(teamCounts.get(team.id) ?? 0)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="hr-td-detail">
          {!selectedTeam ? (
            <p className="hr-td-empty">Select a team to manage members.</p>
          ) : (
            <>
              <div className="hr-td-detail-head">
                {editing ? (
                  <form
                    className="hr-td-create"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void run(async () => {
                        await updateTeam(selectedTeam.id, {
                          name: draftName.trim(),
                          departmentId: draftDepartmentId,
                          managerId: draftManagerId || null,
                        });
                        await reload();
                        setEditing(false);
                      });
                    }}
                  >
                    <input
                      aria-label="Team name"
                      value={draftName}
                      onChange={(event) => setDraftName(event.target.value)}
                      required
                      disabled={busy}
                    />
                    <select
                      aria-label="Department"
                      value={draftDepartmentId}
                      onChange={(event) => setDraftDepartmentId(event.target.value)}
                      required
                      disabled={busy}
                    >
                      {departments.map((department) => (
                        <option key={department.id} value={department.id}>
                          {department.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Manager"
                      value={draftManagerId}
                      onChange={(event) => setDraftManagerId(event.target.value)}
                      disabled={busy}
                    >
                      <option value="">No manager</option>
                      {managers.map((person) => (
                        <option key={person.id} value={person.id}>
                          {fullName(person)}
                        </option>
                      ))}
                    </select>
                    <button type="submit" className="ess-btn ess-btn-primary" disabled={busy}>
                      Save
                    </button>
                    <button type="button" className="ess-btn" onClick={() => setEditing(false)}>
                      Cancel
                    </button>
                  </form>
                ) : (
                  <>
                    <div>
                      <h2>{selectedTeam.name}</h2>
                      <p>
                        {selectedTeam.departmentName} · {selectedTeam.managerName ?? 'No manager'} ·{' '}
                        {peopleLabel(members.length)}
                      </p>
                    </div>
                    <div className="hr-td-actions">
                      <button
                        type="button"
                        className="ess-btn"
                        onClick={() => {
                          setDraftName(selectedTeam.name);
                          setDraftDepartmentId(selectedTeam.departmentId);
                          setDraftManagerId(selectedTeam.managerId ?? '');
                          setEditing(true);
                        }}
                      >
                        Edit team
                      </button>
                      <button
                        type="button"
                        className="ess-btn ess-btn-danger"
                        disabled={busy}
                        onClick={() => {
                          if (
                            !window.confirm(
                              `Remove ${selectedTeam.name}? Move people off the team first.`,
                            )
                          ) {
                            return;
                          }
                          void run(async () => {
                            await deleteTeam(selectedTeam.id);
                            await reload();
                          });
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </>
                )}
              </div>

              <div className="hr-td-people-block">
                <h3>On this team</h3>
                {members.length === 0 ? (
                  <p className="hr-td-empty">No members yet.</p>
                ) : (
                  <ul className="hr-td-people">
                    {members.map((person) => (
                      <li key={person.id}>
                        <EmployeePhoto src={person.photo} name={fullName(person)} size="sm" />
                        <span>
                          <strong>
                            {fullName(person)}
                            {person.id === selectedTeam.managerId ? (
                              <em className="hr-td-badge">Manager</em>
                            ) : null}
                          </strong>
                          <span>{person.designation || person.email}</span>
                        </span>
                        {person.id === selectedTeam.managerId ? null : (
                          <button
                            type="button"
                            className="ess-btn"
                            disabled={busy}
                            onClick={() =>
                              void run(async () => {
                                await updateHrEmployee(person.id, { teamId: null });
                                await reload();
                              })
                            }
                          >
                            Remove
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="hr-td-people-block">
                <h3>Department people to add</h3>
                {unassigned.length === 0 ? (
                  <p className="hr-td-empty">Everyone in this department is already on this team.</p>
                ) : (
                  <ul className="hr-td-people">
                    {unassigned.map((person) => (
                      <li key={person.id}>
                        <EmployeePhoto src={person.photo} name={fullName(person)} size="sm" />
                        <span>
                          <strong>{fullName(person)}</strong>
                          <span>
                            {person.teamName ? `On ${person.teamName}` : 'Unassigned'} ·{' '}
                            {person.designation || person.email}
                          </span>
                        </span>
                        <button
                          type="button"
                          className="ess-btn ess-btn-primary"
                          disabled={busy}
                          onClick={() =>
                            void run(async () => {
                              await updateHrEmployee(person.id, {
                                teamId: selectedTeam.id,
                                departmentId: selectedTeam.departmentId,
                              });
                              await reload();
                            })
                          }
                        >
                          Add
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
