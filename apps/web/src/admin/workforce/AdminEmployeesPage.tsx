import { useMemo, useRef, useState, type FormEvent } from 'react';
import { EmployeePhoto } from '../../ess/components/EmployeePhoto';
import { StatusChip } from '../../ess/components/StatusChip';
import { showToast } from '../../ui/toast';
import {
  clearHrPhoto,
  createHrEmployee,
  deleteHrDocument,
  downloadHrDocument,
  fetchHrEmployee,
  fetchHrEmployees,
  fetchHrOrg,
  fetchHrRoles,
  updateHrEmployee,
  uploadHrDocument,
  uploadHrPhoto,
  type HrEmployee,
  type HrEmployeeWrite,
  type HrNamed,
  type HrOrg,
  type HrRole,
} from '../api/workforceApi';
import { Alert, Empty, Field, Loading, Page, Panel, Stats, Tabs, formatDate, messageOf, useLoad } from '../kit';

const EMPTY_ORG: HrOrg = {
  departments: [],
  locations: [],
  teams: [],
  grades: [],
  levels: [],
  designations: [],
  employmentTypes: [],
};

const DOC_CATEGORIES = ['Offer letter', 'ID proof', 'Address proof', 'Education', 'Experience', 'Contract', 'Other'];

type DetailTab = 'profile' | 'job' | 'documents';
const DETAIL_TABS = [
  { id: 'profile', label: 'Profile' },
  { id: 'job', label: 'Job and access' },
  { id: 'documents', label: 'Documents' },
] as const;

function fullName(person: Pick<HrEmployee, 'firstName' | 'lastName'>) {
  return `${person.firstName} ${person.lastName}`.trim();
}

function Select({
  label,
  value,
  options,
  onChange,
  blank = 'Not set',
}: {
  label: string;
  value: string | null | undefined;
  options: HrNamed[];
  onChange: (value: string | null) => void;
  blank?: string;
}) {
  return (
    <Field label={label}>
      <select value={value ?? ''} onChange={(event) => onChange(event.target.value || null)}>
        <option value="">{blank}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
    </Field>
  );
}

function RolePicker({
  roles,
  selected,
  onChange,
}: {
  roles: HrRole[];
  selected: string[];
  onChange: (codes: string[]) => void;
}) {
  return (
    <fieldset className="la-fieldset">
      <legend>Roles</legend>
      <div className="la-grid">
        {roles.map((role) => (
          <label key={role.code} className="la-check">
            <input
              type="checkbox"
              checked={selected.includes(role.code)}
              onChange={(event) =>
                onChange(event.target.checked ? [...selected, role.code] : selected.filter((code) => code !== role.code))
              }
            />
            <span>
              {role.name} <small>{role.code}</small>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function CreateForm({
  org,
  roles,
  onCreated,
  onCancel,
}: {
  org: HrOrg;
  roles: HrRole[];
  onCreated: (person: HrEmployee) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    designation: '',
    dateOfJoining: '',
  });
  const [org_, setOrg] = useState<Record<string, string | null>>({});
  const [roleCodes, setRoleCodes] = useState<string[]>(['EMP']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const created = await createHrEmployee({
        ...form,
        email: form.email.trim().toLowerCase(),
        dateOfJoining: form.dateOfJoining || null,
        roleCodes,
        departmentId: org_.departmentId ?? null,
        locationId: org_.locationId ?? null,
        teamId: org_.teamId ?? null,
        gradeId: org_.gradeId ?? null,
        levelId: org_.levelId ?? null,
        designationId: org_.designationId ?? null,
        employmentTypeId: org_.employmentTypeId ?? null,
      });
      showToast(`${fullName(created)} was added.`);
      onCreated(created);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  const set = (key: keyof typeof form) => (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));
  const pick = (key: string) => (value: string | null) => setOrg((current) => ({ ...current, [key]: value }));

  return (
    <form className="la-panel la-form" onSubmit={(event) => void submit(event)}>
      <h3>Add employee</h3>
      <div className="la-grid">
        <Field label="First name">
          <input required value={form.firstName} onChange={set('firstName')} />
        </Field>
        <Field label="Last name">
          <input required value={form.lastName} onChange={set('lastName')} />
        </Field>
        <Field label="Work email">
          <input required type="email" value={form.email} onChange={set('email')} />
        </Field>
        <Field label="Temporary password" hint="At least 8 characters. They can change it after signing in.">
          <input required type="password" minLength={8} value={form.password} onChange={set('password')} />
        </Field>
        <Field label="Job title">
          <input required value={form.designation} onChange={set('designation')} />
        </Field>
        <Field label="Date of joining">
          <input type="date" value={form.dateOfJoining} onChange={set('dateOfJoining')} />
        </Field>
        <Select label="Department" value={org_.departmentId} options={org.departments} onChange={pick('departmentId')} />
        <Select label="Location" value={org_.locationId} options={org.locations} onChange={pick('locationId')} />
        <Select
          label="Team"
          value={org_.teamId}
          options={org.teams
            .filter((team) => !org_.departmentId || team.departmentId === org_.departmentId)
            .map((team) => ({ id: team.id, name: team.name }))}
          onChange={pick('teamId')}
        />
        <Select label="Grade" value={org_.gradeId} options={org.grades} onChange={pick('gradeId')} />
        <Select label="Level" value={org_.levelId} options={org.levels} onChange={pick('levelId')} />
        <Select
          label="Employment type"
          value={org_.employmentTypeId}
          options={org.employmentTypes}
          onChange={pick('employmentTypeId')}
        />
      </div>
      <RolePicker roles={roles} selected={roleCodes} onChange={setRoleCodes} />
      <Alert error={error} />
      <div className="la-actions">
        <button type="submit" className="ess-btn ess-btn-primary" disabled={busy || roleCodes.length === 0}>
          {busy ? 'Adding…' : 'Add employee'}
        </button>
        <button type="button" className="ess-btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function Detail({
  person,
  org,
  roles,
  people,
  onChanged,
}: {
  person: HrEmployee;
  org: HrOrg;
  roles: HrRole[];
  people: HrEmployee[];
  onChanged: (person: HrEmployee) => void;
}) {
  const [tab, setTab] = useState<DetailTab>('profile');
  const [draft, setDraft] = useState<HrEmployeeWrite>({});
  const [roleCodes, setRoleCodes] = useState<string[]>(person.roles);
  const [category, setCategory] = useState(DOC_CATEGORIES[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);

  const text = (
    key: 'firstName' | 'lastName' | 'phone' | 'gender' | 'emergencyContactName' | 'emergencyContactPhone' | 'designation',
    fallback: string,
  ) => draft[key] ?? fallback;
  const set = (patch: HrEmployeeWrite) => setDraft((current) => ({ ...current, ...patch }));
  const dirty = Object.keys(draft).length > 0 || roleCodes.join() !== person.roles.join();

  async function run(task: () => Promise<HrEmployee>, done: string) {
    setBusy(true);
    setError(null);
    try {
      const updated = await task();
      onChanged(updated);
      showToast(done);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    await run(async () => {
      const updated = await updateHrEmployee(person.id, {
        ...draft,
        ...(roleCodes.join() !== person.roles.join() ? { roleCodes } : {}),
      });
      setDraft({});
      return updated;
    }, 'Saved.');
  }

  const teams = org.teams.filter((team) => !(draft.departmentId ?? person.departmentId) || team.departmentId === (draft.departmentId ?? person.departmentId));

  return (
    <Panel
      title={fullName(person)}
      note={`${person.employeeCode} · ${person.email}`}
      actions={<StatusChip status={person.status === 'ACTIVE' ? 'Active' : 'Disabled'} />}
    >
      <div className="la-person">
        <EmployeePhoto src={person.photo} name={fullName(person)} size="lg" />
        <div className="la-actions">
          <input
            ref={photoRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void run(() => uploadHrPhoto(person.id, file), 'Photo updated.');
            }}
          />
          <button type="button" className="ess-btn" disabled={busy} onClick={() => photoRef.current?.click()}>
            Change photo
          </button>
          {person.photo ? (
            <button type="button" className="ess-btn" disabled={busy} onClick={() => void run(() => clearHrPhoto(person.id), 'Photo removed.')}>
              Remove photo
            </button>
          ) : null}
        </div>
      </div>

      <Tabs tabs={DETAIL_TABS} value={tab} onChange={setTab} label="Employee sections" />
      <Alert error={error} />

      {tab !== 'documents' ? (
        <form className="la-form" onSubmit={(event) => void save(event)}>
          {tab === 'profile' ? (
            <div className="la-grid">
              <Field label="First name">
                <input value={text('firstName', person.firstName)} onChange={(e) => set({ firstName: e.target.value })} />
              </Field>
              <Field label="Last name">
                <input value={text('lastName', person.lastName)} onChange={(e) => set({ lastName: e.target.value })} />
              </Field>
              <Field label="Phone">
                <input value={text('phone', person.phone)} onChange={(e) => set({ phone: e.target.value })} />
              </Field>
              <Field label="Gender">
                <select value={text('gender', person.gender)} onChange={(e) => set({ gender: e.target.value })}>
                  <option value="">Not set</option>
                  <option>Female</option>
                  <option>Male</option>
                  <option>Other</option>
                </select>
              </Field>
              <Field label="Date of birth">
                <input
                  type="date"
                  value={(draft.dateOfBirth ?? person.dateOfBirth ?? '').slice(0, 10)}
                  onChange={(e) => set({ dateOfBirth: e.target.value || null })}
                />
              </Field>
              <Field label="Date of joining">
                <input
                  type="date"
                  value={(draft.dateOfJoining ?? person.dateOfJoining ?? '').slice(0, 10)}
                  onChange={(e) => set({ dateOfJoining: e.target.value || null })}
                />
              </Field>
              <Field label="Emergency contact">
                <input
                  value={text('emergencyContactName', person.emergencyContactName)}
                  onChange={(e) => set({ emergencyContactName: e.target.value })}
                />
              </Field>
              <Field label="Emergency phone">
                <input
                  value={text('emergencyContactPhone', person.emergencyContactPhone)}
                  onChange={(e) => set({ emergencyContactPhone: e.target.value })}
                />
              </Field>
            </div>
          ) : (
            <>
              <div className="la-grid">
                <Field label="Job title">
                  <input value={text('designation', person.designation)} onChange={(e) => set({ designation: e.target.value })} />
                </Field>
                <Select
                  label="Department"
                  value={draft.departmentId ?? person.departmentId}
                  options={org.departments}
                  onChange={(id) => set({ departmentId: id, teamId: null })}
                />
                <Select label="Location" value={draft.locationId ?? person.locationId} options={org.locations} onChange={(id) => set({ locationId: id })} />
                <Select
                  label="Team"
                  value={draft.teamId ?? person.teamId}
                  options={teams.map((team) => ({ id: team.id, name: team.name }))}
                  onChange={(id) => set({ teamId: id })}
                />
                <Select
                  label="Reports to"
                  value={draft.managerId ?? person.managerId}
                  options={people.filter((other) => other.id !== person.id).map((other) => ({ id: other.id, name: fullName(other) }))}
                  onChange={(id) => set({ managerId: id })}
                />
                <Select label="Grade" value={draft.gradeId ?? person.gradeId} options={org.grades} onChange={(id) => set({ gradeId: id })} />
                <Select label="Level" value={draft.levelId ?? person.levelId} options={org.levels} onChange={(id) => set({ levelId: id })} />
                <Select
                  label="Employment type"
                  value={draft.employmentTypeId ?? person.employmentTypeId}
                  options={org.employmentTypes}
                  onChange={(id) => set({ employmentTypeId: id })}
                />
                <Field label="Account status">
                  <select value={draft.status ?? person.status} onChange={(e) => set({ status: e.target.value as 'ACTIVE' | 'DISABLED' })}>
                    <option value="ACTIVE">Active</option>
                    <option value="DISABLED">Disabled</option>
                  </select>
                </Field>
                <Field label="Reset password" hint="Leave blank to keep the current password.">
                  <input type="password" minLength={8} value={draft.password ?? ''} onChange={(e) => set({ password: e.target.value || undefined })} />
                </Field>
              </div>
              <RolePicker roles={roles} selected={roleCodes} onChange={setRoleCodes} />
            </>
          )}
          <div className="la-actions">
            <button type="submit" className="ess-btn ess-btn-primary" disabled={busy || !dirty}>
              {busy ? 'Saving…' : 'Save changes'}
            </button>
            {dirty ? (
              <button
                type="button"
                className="ess-btn"
                onClick={() => {
                  setDraft({});
                  setRoleCodes(person.roles);
                }}
              >
                Discard
              </button>
            ) : null}
          </div>
        </form>
      ) : (
        <div className="la-stack">
          <div className="la-filters">
            <select className="la-input" aria-label="Document category" value={category} onChange={(e) => setCategory(e.target.value)}>
              {DOC_CATEGORIES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <input
              ref={fileRef}
              type="file"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void run(() => uploadHrDocument(person.id, file, category), 'Document uploaded.');
              }}
            />
            <button type="button" className="ess-btn ess-btn-primary" disabled={busy} onClick={() => fileRef.current?.click()}>
              Upload document
            </button>
          </div>
          {person.documents?.length ? (
            <div className="la-table-wrap">
              <table className="la-table">
                <thead>
                  <tr>
                    <th>File</th>
                    <th>Category</th>
                    <th>Uploaded</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {person.documents.map((doc) => (
                    <tr key={doc.id}>
                      <td>{doc.fileName}</td>
                      <td>{doc.category}</td>
                      <td>{formatDate(doc.uploadedAt)}</td>
                      <td>
                        <div className="la-actions">
                          <button type="button" className="ess-btn" onClick={() => void downloadHrDocument(person.id, doc.id, doc.fileName)}>
                            Download
                          </button>
                          <button
                            type="button"
                            className="ess-btn ess-btn-danger"
                            disabled={busy}
                            onClick={() => void run(() => deleteHrDocument(person.id, doc.id), 'Document removed.')}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No documents yet.</Empty>
          )}
        </div>
      )}
    </Panel>
  );
}

export function AdminEmployeesPage() {
  const list = useLoad(fetchHrEmployees);
  const org = useLoad(fetchHrOrg);
  const roles = useLoad(fetchHrRoles);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [status, setStatus] = useState<'ALL' | 'ACTIVE' | 'DISABLED'>('ALL');
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState<HrEmployee | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  const people = list.data ?? [];
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return people.filter((person) => {
      if (status !== 'ALL' && person.status !== status) return false;
      if (departmentId && person.departmentId !== departmentId) return false;
      if (!term) return true;
      return [fullName(person), person.employeeCode, person.email, person.designation].some((part) => part.toLowerCase().includes(term));
    });
  }, [people, search, status, departmentId]);

  async function open(id: string) {
    setSelectedId(id);
    setCreating(false);
    setDetailError(null);
    try {
      setDetail(await fetchHrEmployee(id));
    } catch (err) {
      setDetail(null);
      setDetailError(messageOf(err));
    }
  }

  const orgData = org.data ?? EMPTY_ORG;
  const active = people.filter((person) => person.status === 'ACTIVE').length;

  return (
    <Page
      title="Employees"
      subtitle="Everyone in the company: profile, job and access, and documents."
      actions={
        <button
          type="button"
          className="ess-btn ess-btn-primary"
          onClick={() => {
            setCreating((on) => !on);
            setSelectedId(null);
            setDetail(null);
          }}
        >
          {creating ? 'Close' : 'Add employee'}
        </button>
      }
    >
      <Stats items={[['Employees', people.length], ['Active', active], ['Disabled', people.length - active], ['Departments', orgData.departments.length]]} />
      <Alert error={list.error ?? org.error ?? roles.error} />

      {creating ? (
        <CreateForm
          org={orgData}
          roles={roles.data ?? []}
          onCancel={() => setCreating(false)}
          onCreated={(person) => {
            setCreating(false);
            void list.reload();
            void open(person.id);
          }}
        />
      ) : null}

      <div className="la-split">
        <Panel title="People" note={`${visible.length} of ${people.length}`}>
          <div className="la-filters">
            <input type="search" className="la-input" placeholder="Search name, code, email" aria-label="Search employees" value={search} onChange={(e) => setSearch(e.target.value)} />
            <select className="la-input" aria-label="Department" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
              <option value="">All departments</option>
              {orgData.departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
            <select className="la-input" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="DISABLED">Disabled</option>
            </select>
          </div>
          {list.loading && !list.data ? <Loading what="employees" /> : null}
          {visible.length === 0 && !list.loading ? <Empty>No one matches.</Empty> : null}
          <div className="la-table-wrap">
            <table className="la-table">
              <tbody>
                {visible.map((person) => (
                  <tr key={person.id} className={person.id === selectedId ? 'is-selected' : undefined}>
                    <td>
                      <button type="button" className="la-rowlink" onClick={() => void open(person.id)}>
                        <EmployeePhoto src={person.photo} name={fullName(person)} size="sm" />
                        <span>
                          <strong>{fullName(person)}</strong>
                          <small>
                            {person.employeeCode} · {person.designation || 'No title'} · {person.departmentName ?? 'No department'}
                          </small>
                        </span>
                      </button>
                    </td>
                    <td>{person.status === 'ACTIVE' ? null : <StatusChip status="Disabled" />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="la-stack">
          <Alert error={detailError} />
          {detail ? (
            <Detail
              key={detail.id}
              person={detail}
              org={orgData}
              roles={roles.data ?? []}
              people={people}
              onChanged={(updated) => {
                setDetail(updated);
                void list.reload();
              }}
            />
          ) : (
            <Panel>
              <Empty>Select someone to see their details.</Empty>
            </Panel>
          )}
        </div>
      </div>
    </Page>
  );
}
