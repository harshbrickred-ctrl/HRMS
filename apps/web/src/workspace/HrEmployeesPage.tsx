import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import { EmployeePhoto } from '../ess/components/EmployeePhoto';
import {
  assignableRoles,
  canAssignRole,
  roleLabel,
  rolesSeniorToActor,
} from './roleCatalog';
import { downloadExcel } from './excelDownload';
import {
  createHrEmployee,
  fetchHrEmployees,
  fetchHrOrg,
  fetchHrRoles,
  updateHrEmployee,
  type HrEmployee,
  type HrOrg,
  type HrRole,
} from './hrApi';
import { salaryFromCtc } from './ctcSalary';
import { EmployeeInsuranceSection } from './EmployeeInsuranceSection';
import { showToast } from '../ui/toast';
import './hr-master.css';

type Draft = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  designation: string;
  dateOfBirth: string;
  joinedOn: string;
  gender: '' | 'Male' | 'Female' | 'Others';
  aadhaarNumber: string;
  mobileNumber: string;
  emergencyContactName: string;
  emergencyContactNumber: string;
  fatherName: string;
  spouseName: string;
  allowSelfFill: boolean;
  roleCodes: string[];
  departmentId: string;
  locationId: string;
  teamId: string;
  managerId: string;
  project: string;
  level: string;
  status: 'ACTIVE' | 'DISABLED';
  panNumber: string;
  includePf: boolean;
  pfNumber: string;
  uanNumber: string;
  pfExcessContribution: string;
  includeEsi: boolean;
  includeLwf: boolean;
  bankName: string;
  ifscCode: string;
  bankAccountNumber: string;
  ctc: string;
  insurance: string;
};

type StatusFilter = 'ALL' | 'ACTIVE' | 'DISABLED';

const STEPS = ['Employee Details', 'Employee Position', 'Statutory Info', 'Bank Details', 'Salary', 'Review'] as const;

const STEP_COPY = [
  'Name, identity, contacts, reporting manager, and the password they will use to sign in.',
  'Role, location, designation, project, department, and level.',
  'PAN and the statutory schemes that apply. PF details open when Include PF is selected.',
  'Bank name, IFSC, and the account salary is paid into.',
  'Enter yearly CTC and the monthly insurance amount. PF and insurance are deducted from this month’s gross.',
  'Check the record, then create the account.',
];

const emptyDraft = (): Draft => ({
  firstName: '',
  lastName: '',
  email: '',
  password: '',
  designation: '',
  dateOfBirth: '',
  joinedOn: '',
  gender: '',
  aadhaarNumber: '',
  mobileNumber: '',
  emergencyContactName: '',
  emergencyContactNumber: '',
  fatherName: '',
  spouseName: '',
  allowSelfFill: false,
  roleCodes: ['EMP'],
  departmentId: '',
  locationId: '',
  teamId: '',
  managerId: '',
  project: '',
  level: '',
  status: 'ACTIVE',
  panNumber: '',
  includePf: false,
  pfNumber: '',
  uanNumber: '',
  pfExcessContribution: '',
  includeEsi: false,
  includeLwf: false,
  bankName: '',
  ifscCode: '',
  bankAccountNumber: '',
  ctc: '',
  insurance: '',
});

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong';
}

function money(value: number) {
  return `₹${value.toLocaleString('en-IN')}`;
}

function rupees(raw: string) {
  return money(amount(raw) ?? 0);
}

function todayInput() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function fullName(person: { firstName: string; lastName: string }) {
  return `${person.firstName} ${person.lastName}`.trim();
}

function incomplete(person: HrEmployee) {
  return !person.departmentId || !person.locationId || !person.designation.trim();
}

function draftFrom(person: HrEmployee): Draft {
  return {
    firstName: person.firstName,
    lastName: person.lastName,
    email: person.email,
    password: '',
    designation: person.designation,
    dateOfBirth: person.dateOfBirth ?? '',
    joinedOn: person.joinedOn ?? '',
    gender: person.gender === 'Male' || person.gender === 'Female' || person.gender === 'Others' ? person.gender : '',
    aadhaarNumber: person.aadhaarNumber ?? '',
    mobileNumber: person.mobileNumber ?? '',
    emergencyContactName: person.emergencyContactName ?? '',
    emergencyContactNumber: person.emergencyContactNumber ?? '',
    fatherName: person.fatherName ?? '',
    spouseName: person.spouseName ?? '',
    allowSelfFill: person.allowSelfFill ?? false,
    roleCodes: person.roles,
    departmentId: person.departmentId ?? '',
    locationId: person.locationId ?? '',
    teamId: person.teamId ?? '',
    managerId: person.managerId ?? '',
    project: person.project ?? '',
    level: person.level ?? '',
    status: person.status,
    panNumber: person.panNumber ?? '',
    includePf: person.includePf ?? false,
    pfNumber: person.pfNumber ?? '',
    uanNumber: person.uanNumber ?? '',
    pfExcessContribution: person.pfExcessContribution ? String(person.pfExcessContribution) : '',
    includeEsi: person.includeEsi ?? false,
    includeLwf: person.includeLwf ?? false,
    bankName: person.bankName ?? '',
    ifscCode: person.ifscCode ?? '',
    bankAccountNumber: person.bankAccountNumber ?? '',
    ctc: person.salary?.ctc
      ? String(person.salary.ctc)
      : person.salary?.basic
        ? String(person.salary.basic * 2 * 12)
        : '',
    insurance: person.salary?.insurance ? String(person.salary.insurance) : '',
  };
}

function amount(raw: string) {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  if (!/^\d+$/.test(trimmed)) return null;
  return Number(trimmed);
}

function bankError(form: Draft, required: boolean) {
  const name = form.bankName.trim();
  const ifsc = form.ifscCode.trim().toUpperCase();
  const account = form.bankAccountNumber.replace(/\s/g, '');
  if (!required && !name && !ifsc && !account) return null;
  if (!name) return 'Enter the bank name.';
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) return 'Enter a valid 11-character IFSC code.';
  if (!/^\d{9,18}$/.test(account)) return 'Enter the bank account number, 9 to 18 digits.';
  return null;
}

function salaryError(form: Draft, required: boolean) {
  if (form.ctc.trim() && amount(form.ctc) == null) return 'CTC must be a whole number of rupees.';
  const ctc = amount(form.ctc) ?? 0;
  if (required && ctc <= 0) return 'Enter CTC.';
  if (form.insurance.trim() && amount(form.insurance) == null) return 'Insurance must be a whole number of rupees.';
  if (ctc > 0 && salaryFromCtc(ctc).special < 0) {
    return 'CTC is too low for basic, HRA and the ₹1,400 statutory bonus.';
  }
  return null;
}

function payPayload(form: Draft) {
  return {
    bankName: form.bankName.trim(),
    ifscCode: form.ifscCode.trim().toUpperCase(),
    bankAccountNumber: form.bankAccountNumber.replace(/\s/g, ''),
    ctc: amount(form.ctc) ?? 0,
    insurance: amount(form.insurance) ?? 0,
  };
}

function dateProblem(value: string, label: string, required: boolean) {
  if (!value) return required ? `Enter ${label}.` : null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${label} is not a valid date.`;
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return `${label} is not a valid date.`;
  return null;
}

function digits(value: string) {
  return value.replace(/\s/g, '');
}

function detailsError(form: Draft, editing: boolean) {
  if (!form.firstName.trim() || !form.lastName.trim()) return 'Enter a first and last name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return 'Enter a valid work email.';
  const birth = dateProblem(form.dateOfBirth, 'date of birth', !editing);
  if (birth) return birth;
  if (form.dateOfBirth && form.dateOfBirth >= todayInput()) return 'Date of birth must be in the past.';
  const joined = dateProblem(form.joinedOn, 'date of joining', !editing);
  if (joined) return joined;
  if (!editing && !form.gender) return 'Select a gender.';
  const aadhaar = digits(form.aadhaarNumber);
  if (aadhaar && !/^\d{12}$/.test(aadhaar)) return 'Aadhaar number must be 12 digits.';
  const mobile = digits(form.mobileNumber);
  if (mobile && !/^\d{10}$/.test(mobile)) return 'Mobile number must be 10 digits.';
  const emergency = digits(form.emergencyContactNumber);
  if (emergency && !/^\d{10}$/.test(emergency)) return 'Emergency contact number must be 10 digits.';
  if (!editing && form.password.length < 8) return 'Password must be at least 8 characters.';
  if (editing && form.password && form.password.length < 8) {
    return 'A new password must be at least 8 characters.';
  }
  return null;
}

function statutoryError(form: Draft) {
  const pan = form.panNumber.trim().toUpperCase();
  if (pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) return 'Enter a valid PAN number.';
  if (form.includePf) {
    const uan = digits(form.uanNumber);
    if (uan && !/^\d{12}$/.test(uan)) return 'UAN number must be 12 digits.';
    if (form.pfExcessContribution.trim() && amount(form.pfExcessContribution) == null) {
      return 'PF excess contribution must be a whole number of rupees.';
    }
  }
  return null;
}

function profilePayload(form: Draft) {
  return {
    gender: form.gender,
    aadhaarNumber: digits(form.aadhaarNumber),
    mobileNumber: digits(form.mobileNumber),
    emergencyContactName: form.emergencyContactName.trim(),
    emergencyContactNumber: digits(form.emergencyContactNumber),
    fatherName: form.fatherName.trim(),
    spouseName: form.spouseName.trim(),
    allowSelfFill: form.allowSelfFill,
    project: form.project.trim(),
    level: form.level.trim(),
    panNumber: form.panNumber.trim().toUpperCase(),
    includePf: form.includePf,
    pfNumber: form.includePf ? form.pfNumber.trim() : '',
    uanNumber: form.includePf ? digits(form.uanNumber) : '',
    pfExcessContribution: form.includePf ? amount(form.pfExcessContribution) ?? 0 : 0,
    includeEsi: form.includeEsi,
    includeLwf: form.includeLwf,
  };
}

function accessError(form: Draft) {
  if (!form.roleCodes.length) return 'Choose at least one role.';
  return null;
}

export function HrEmployeesPage() {
  const { user } = useAuth();
  const [org, setOrg] = useState<HrOrg | null>(null);
  const [roles, setRoles] = useState<HrRole[]>([]);
  const [employees, setEmployees] = useState<HrEmployee[]>([]);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<'directory' | 'add' | 'record'>('directory');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<Draft>(emptyDraft);
  const [baseline, setBaseline] = useState('');
  const [step, setStep] = useState(0);
  const [query, setQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [incompleteOnly, setIncompleteOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selected = employees.find((person) => person.id === selectedId) ?? null;
  const actorRoles = user?.roles ?? [];
  const visibleRoles = useMemo(
    () => assignableRoles(actorRoles, roles),
    [actorRoles, roles],
  );
  const roleChangesLocked = rolesSeniorToActor(actorRoles, form.roleCodes).length > 0;
  const teams = useMemo(() => {
    const all = [...(org?.teams ?? [])].sort((left, right) =>
      `${left.departmentName} ${left.name}`.localeCompare(`${right.departmentName} ${right.name}`),
    );
    if (!form.departmentId) return all;
    const matched = all.filter((team) => team.departmentId === form.departmentId);
    const others = all.filter((team) => team.departmentId !== form.departmentId);
    return [...matched, ...others];
  }, [org, form.departmentId]);
  const managers = employees.filter(
    (person) =>
      person.id !== selectedId &&
      (person.roles ?? []).some((role) => role === 'MGR' || role === 'MANAGER'),
  );

  async function reload() {
    const [nextOrg, nextRoles, nextEmployees] = await Promise.all([
      fetchHrOrg(),
      fetchHrRoles(),
      fetchHrEmployees(),
    ]);
    setOrg(nextOrg);
    setRoles(nextRoles);
    setEmployees(nextEmployees);
    setReady(true);
    return nextEmployees;
  }

  useEffect(() => {
    void reload().catch((err) => setError(messageOf(err)));
  }, []);

  function remember(next: Draft) {
    setForm(next);
    setBaseline(JSON.stringify(next));
  }

  function dirty() {
    return JSON.stringify(form) !== baseline;
  }

  function confirmLeave(prompt: string) {
    if (!dirty()) return true;
    return window.confirm(prompt);
  }

  function openDirectory() {
    setMode('directory');
    setSelectedId(null);
    setError(null);
  }

  function startAdd() {
    const next = emptyDraft();
    remember(next);
    setSelectedId(null);
    setStep(0);
    setError(null);
    setMessage(null);
    setMode('add');
  }

  function startRecord(person: HrEmployee) {
    remember(draftFrom(person));
    setSelectedId(person.id);
    setError(null);
    setMessage(null);
    setMode('record');
  }

  function toggleRole(code: string) {
    if (!canAssignRole(actorRoles, code)) return;
    setForm((current) => ({
      ...current,
      roleCodes: current.roleCodes.includes(code)
        ? current.roleCodes.filter((item) => item !== code)
        : [...current.roleCodes, code],
    }));
  }

  function advance() {
    const problem =
      step === 0
        ? detailsError(form, false)
        : step === 1
          ? accessError(form)
          : step === 2
            ? statutoryError(form)
            : step === 3
              ? bankError(form, true)
              : step === 4
                ? salaryError(form, true)
                : null;
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setStep((current) => Math.min(current + 1, STEPS.length - 1));
  }

  function placement() {
    return {
      departmentId: form.departmentId || null,
      locationId: form.locationId || null,
      teamId: form.teamId || null,
      managerId: form.managerId || null,
    };
  }

  async function createAccount() {
    const problem =
      detailsError(form, false) ??
      accessError(form) ??
      statutoryError(form) ??
      bankError(form, true) ??
      salaryError(form, true);
    if (problem) {
      setError(problem);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await createHrEmployee({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        password: form.password,
        designation: form.designation.trim(),
        dateOfBirth: form.dateOfBirth,
        joinedOn: form.joinedOn,
        ...profilePayload(form),
        roleCodes: form.roleCodes,
        departmentId: form.departmentId || undefined,
        locationId: form.locationId || undefined,
        teamId: form.teamId || undefined,
        managerId: form.managerId || undefined,
        status: form.status,
        ...payPayload(form),
      });
      const rows = await reload();
      const fresh = rows.find((person) => person.id === created.id) ?? created;
      startRecord(fresh);
      setMessage(`Account created for ${fresh.email}. Employee code ${fresh.employeeCode}.`);
      showToast(`Account created for ${fresh.email}. Employee code ${fresh.employeeCode}.`);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function saveRecord(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    const problem =
      detailsError(form, true) ?? accessError(form) ?? statutoryError(form) ?? bankError(form, false) ?? salaryError(form, false);
    if (problem) {
      setError(problem);
      setMessage(null);
      return;
    }
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      const updated = await updateHrEmployee(selected.id, {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        designation: form.designation.trim(),
        dateOfBirth: form.dateOfBirth || null,
        joinedOn: form.joinedOn || null,
        ...profilePayload(form),
        ...(roleChangesLocked ? {} : { roleCodes: form.roleCodes }),
        ...placement(),
        status: form.status,
        password: form.password.trim() || undefined,
        ...payPayload(form),
      });
      const rows = await reload();
      const fresh = rows.find((person) => person.id === updated.id) ?? updated;
      startRecord(fresh);
      setMessage('Employee saved.');
      showToast('Employee saved.');
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setSubmitting(false);
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return employees
      .filter((person) => {
        if (statusFilter !== 'ALL' && person.status !== statusFilter) return false;
        if (departmentFilter && person.departmentId !== departmentFilter) return false;
        if (incompleteOnly && !incomplete(person)) return false;
        if (!q) return true;
        return [
          fullName(person),
          person.email,
          person.employeeCode,
          person.designation,
          person.departmentName ?? '',
          person.locationName ?? '',
          person.managerName ?? '',
        ]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => fullName(a).localeCompare(fullName(b)));
  }, [departmentFilter, employees, incompleteOnly, query, statusFilter]);

  const activeCount = employees.filter((person) => person.status === 'ACTIVE').length;

  function downloadList() {
    const headers = [
      'Employee code',
      'Name',
      'Email',
      'Designation',
      'Department',
      'Location',
      'Team',
      'Reporting manager',
      'Status',
      'Roles',
      'Date of birth',
      'Date of joining',
      'Gender',
      'Aadhaar number',
      'Mobile number',
      'Emergency contact name',
      'Emergency contact number',
      "Father's name",
      'Spouse name',
      'Allow self fill',
      'Project',
      'Level',
      'PAN number',
      'Include PF',
      'PF number',
      'UAN number',
      'PF excess contribution',
      'Include ESI',
      'Include LWF',
      'Bank name',
      'IFSC code',
      'Bank account number',
      'CTC per year',
    ];
    const rows = filtered.map((person) => [
      person.employeeCode,
      fullName(person),
      person.email,
      person.designation,
      person.departmentName ?? '',
      person.locationName ?? '',
      person.teamName ?? '',
      person.managerName ?? '',
      person.status === 'ACTIVE' ? 'Active' : 'Inactive',
      person.roles.map((code) => roleLabel(code)).join(', '),
      person.dateOfBirth ?? '',
      person.joinedOn ?? '',
      person.gender,
      person.aadhaarNumber,
      person.mobileNumber,
      person.emergencyContactName,
      person.emergencyContactNumber,
      person.fatherName,
      person.spouseName,
      person.allowSelfFill ? 'Yes' : 'No',
      person.project,
      person.level,
      person.panNumber,
      person.includePf ? 'Yes' : 'No',
      person.includePf ? person.pfNumber : '',
      person.includePf ? person.uanNumber : '',
      person.includePf ? person.pfExcessContribution : '',
      person.includeEsi ? 'Yes' : 'No',
      person.includeLwf ? 'Yes' : 'No',
      person.bankName,
      person.ifscCode,
      person.bankAccountNumber,
      person.salary?.ctc ?? '',
    ]);
    downloadExcel(`employees-${todayInput()}.xlsx`, 'Employees', [headers, ...rows]);
  }

  function labelOf(id: string, rows: Array<{ id: string; name: string }> | undefined) {
    return rows?.find((row) => row.id === id)?.name ?? 'Unassigned';
  }

  function roleNames(codes: string[]) {
    return codes
      .map((code) => roles.find((role) => role.code === code)?.name ?? code)
      .join(', ');
  }

  const fields = EmployeeFields({
    form,
    setForm,
    org,
    teams,
    managers,
    roles: visibleRoles,
    roleChangesLocked,
    emailLocked: mode === 'record',
    passwordRequired: mode === 'add',
    onToggleRole: toggleRole,
  });

  if (mode === 'add') {
    return (
      <div className="hr-master hr-add">
        <form
          className="hr-flow"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (step < STEPS.length - 1) advance();
            else void createAccount();
          }}
        >
          <div className="hr-flow-head">
            <button
              type="button"
              className="hr-back"
              onClick={() => {
                if (confirmLeave('Leave this new member without creating the account?')) openDirectory();
              }}
            >
              Back to directory
            </button>
            <div className="hr-flow-title">
              <h2>Add employee</h2>
              <p className="hr-flow-kicker">
                {step + 1} of {STEPS.length}
              </p>
            </div>
          </div>
          <ol className="hr-steps" aria-label="Add employee steps">
            {STEPS.map((label, index) => (
              <li key={label}>
                <button
                  type="button"
                  className={`hr-step${index === step ? ' is-current' : ''}${index < step ? ' is-done' : ''}`}
                  aria-current={index === step ? 'step' : undefined}
                  disabled={index > step}
                  onClick={() => {
                    if (index < step) {
                      setError(null);
                      setStep(index);
                    }
                  }}
                >
                  <span className="hr-step-bar" aria-hidden="true" />
                  <span className="hr-step-label">
                    <span className="hr-step-index">{index + 1}</span>
                    {label}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <section className="hr-panel" key={step} aria-label={STEPS[step]}>
            <header className="hr-panel-head">
              <h3>{STEPS[step]}</h3>
              <p>{STEP_COPY[step]}</p>
            </header>
            {error ? (
              <p className="hr-alert" role="alert">
                {error}
              </p>
            ) : null}
            {step === 0 ? fields.details : null}
            {step === 1 ? fields.position : null}
            {step === 2 ? fields.statutory : null}
            {step === 3 ? fields.bank : null}
            {step === 4 ? fields.salary : null}
            {step === 5 ? (
              <Review
                form={form}
                department={labelOf(form.departmentId, org?.departments)}
                location={labelOf(form.locationId, org?.locations)}
                team={labelOf(form.teamId, org?.teams)}
                manager={
                  managers.find((person) => person.id === form.managerId)
                    ? fullName(managers.find((person) => person.id === form.managerId)!)
                    : 'No manager'
                }
                roles={roleNames(form.roleCodes)}
              />
            ) : null}
            <div className="hr-flow-actions">
              <button
                type="button"
                className="ess-btn"
                onClick={() => {
                  if (confirmLeave('Leave this new member without creating the account?')) openDirectory();
                }}
              >
                Cancel
              </button>
              <div className="hr-flow-actions-end">
                {step > 0 ? (
                  <button
                    type="button"
                    className="ess-btn"
                    onClick={() => {
                      setError(null);
                      setStep((current) => current - 1);
                    }}
                  >
                    Back
                  </button>
                ) : null}
                <button type="submit" className="ess-btn ess-btn-primary" disabled={submitting}>
                  {step < STEPS.length - 1 ? 'Continue' : submitting ? 'Creating…' : 'Create account'}
                </button>
              </div>
            </div>
          </section>
        </form>
      </div>
    );
  }

  if (mode === 'record' && selected) {
    return (
      <div className="hr-master">
        <form className="hr-record" noValidate onSubmit={(event) => void saveRecord(event)}>
          <div className="hr-record-head">
            <button
              type="button"
              className="ess-btn"
              onClick={() => {
                if (confirmLeave('Leave without saving changes to this member?')) openDirectory();
              }}
            >
              Back to directory
            </button>
            <h2>{fullName(form) || fullName(selected)}</h2>
            <p className="hr-record-meta">
              {selected.employeeCode}
              {form.designation ? ` · ${form.designation}` : ''}
              {form.email ? ` · ${form.email}` : ''}
            </p>
          </div>
          {error ? (
            <p className="hr-alert" role="alert">
              {error}
            </p>
          ) : null}
          {message ? (
            <p className="hr-status-note" role="status">
              {message}
            </p>
          ) : null}
          <div className="hr-sections">
            <section className="hr-panel hr-section">
              <h3>Employee Details</h3>
              {fields.details}
            </section>
            <section className="hr-panel hr-section">
              <h3>Employee Position</h3>
              {fields.position}
            </section>
            <section className="hr-panel hr-section">
              <h3>Statutory Info</h3>
              {fields.statutory}
            </section>
            <section className="hr-panel hr-section">
              <h3>Bank</h3>
              {fields.bank}
            </section>
            <section className="hr-panel hr-section">
              <h3>Salary structure</h3>
              {fields.salary}
            </section>
          </div>
          <div className="hr-record-actions">
            <button
              type="button"
              className="ess-btn"
              onClick={() => {
                if (confirmLeave('Leave without saving changes to this member?')) openDirectory();
              }}
            >
              Cancel
            </button>
            <div className="hr-record-actions-end">
              <button type="submit" className="ess-btn ess-btn-primary" disabled={submitting}>
                {submitting ? 'Saving…' : 'Save member'}
              </button>
            </div>
          </div>
        </form>
        <EmployeeInsuranceSection
          employeeId={selected.id}
          policies={selected.insurances ?? []}
          onSaved={(policies) => {
            setEmployees((current) =>
              current.map((person) => (person.id === selected.id ? { ...person, insurances: policies } : person)),
            );
          }}
        />
      </div>
    );
  }

  return (
    <div className="hr-master">
      <div className="hr-master-bar">
        <p className="hr-master-lead">
          {ready
            ? `${employees.length} people · ${activeCount} active. Search, filter, or add a member.`
            : 'Loading the employee directory…'}
        </p>
        <div className="hr-master-actions">
          <button
            type="button"
            className="ess-btn"
            disabled={!ready || filtered.length === 0}
            onClick={downloadList}
          >
            Download Excel
          </button>
          <button type="button" className="ess-btn ess-btn-primary" onClick={startAdd}>
            Add member
          </button>
        </div>
      </div>
      {error ? (
        <p className="hr-alert" role="alert">
          {error}
        </p>
      ) : null}
      <div className="hr-master-filters">
        <input
          className="hr-master-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name, email, or code"
          aria-label="Search employees"
        />
        <select
          value={departmentFilter}
          onChange={(event) => setDepartmentFilter(event.target.value)}
          aria-label="Filter by department"
        >
          <option value="">All departments</option>
          {org?.departments.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </select>
        <div className="hr-segment" role="group" aria-label="Filter by account status">
          {(
            [
              ['ALL', 'All'],
              ['ACTIVE', 'Active'],
              ['DISABLED', 'Inactive'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={statusFilter === value}
              onClick={() => setStatusFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="hr-check">
          <input
            type="checkbox"
            checked={incompleteOnly}
            onChange={(event) => setIncompleteOnly(event.target.checked)}
          />
          Incomplete only
        </label>
      </div>
      <section className="ess-panel hr-master-table">
        <div className="ess-table-wrap">
          <table className="ess-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Employee id</th>
                <th>Department</th>
                <th>Location</th>
                <th>Team</th>
                <th>Manager</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((person) => (
                <tr
                  key={person.id}
                  tabIndex={0}
                  onClick={() => startRecord(person)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      startRecord(person);
                    }
                  }}
                >
                  <td data-label="Member">
                    <span className="hr-person">
                      <EmployeePhoto src={person.photo} name={fullName(person)} size="sm" />
                      <span className="hr-person-copy">
                        <strong>{fullName(person)}</strong>
                        <span>{person.designation || person.email}</span>
                      </span>
                    </span>
                  </td>
                  <td data-label="Employee id">{person.employeeCode}</td>
                  <td data-label="Department">{person.departmentName ?? '—'}</td>
                  <td data-label="Location">{person.locationName ?? '—'}</td>
                  <td data-label="Team">{person.teamName ?? '—'}</td>
                  <td data-label="Manager">{person.managerName ?? '—'}</td>
                  <td data-label="Status">
                    <span className="hr-status">
                      <span
                        className={`ess-chip ${person.status === 'ACTIVE' ? 'ess-chip-approved' : 'ess-chip-withdrawn'}`}
                      >
                        {person.status === 'ACTIVE' ? 'Active' : 'Inactive'}
                      </span>
                      {incomplete(person) ? (
                        <span className="ess-chip ess-chip-pendingcorrection">Incomplete</span>
                      ) : null}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {ready && filtered.length === 0 ? (
            <p className="hr-empty">No members match these filters.</p>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function EmployeeFields({
  form,
  setForm,
  org,
  teams,
  managers,
  roles,
  roleChangesLocked,
  emailLocked,
  passwordRequired,
  onToggleRole,
}: {
  form: Draft;
  setForm: (update: (current: Draft) => Draft) => void;
  org: HrOrg | null;
  teams: HrOrg['teams'];
  managers: HrEmployee[];
  roles: HrRole[];
  roleChangesLocked: boolean;
  emailLocked: boolean;
  passwordRequired: boolean;
  onToggleRole: (code: string) => void;
}) {
  return {
    details: (
      <div className="hr-grid">
        <TextField
          id="emp-first"
          label="First name"
          value={form.firstName}
          required
          onChange={(value) => setForm((current) => ({ ...current, firstName: value }))}
        />
        <TextField
          id="emp-last"
          label="Last name"
          value={form.lastName}
          required
          onChange={(value) => setForm((current) => ({ ...current, lastName: value }))}
        />
        <TextField
          id="emp-dob"
          label="Date of birth"
          type="date"
          value={form.dateOfBirth}
          required={passwordRequired}
          onChange={(value) => setForm((current) => ({ ...current, dateOfBirth: value }))}
        />
        <TextField
          id="emp-aadhaar"
          label="Aadhaar number"
          value={form.aadhaarNumber}
          onChange={(value) => setForm((current) => ({ ...current, aadhaarNumber: value }))}
        />
        <SelectField
          id="emp-gender"
          label="Gender"
          value={form.gender}
          onChange={(value) => setForm((current) => ({ ...current, gender: value as Draft['gender'] }))}
        >
          <option value="">Select</option>
          <option value="Male">Male</option>
          <option value="Female">Female</option>
          <option value="Others">Others</option>
        </SelectField>
        <SelectField
          id="emp-manager"
          label="Reporting manager"
          value={form.managerId}
          onChange={(value) => setForm((current) => ({ ...current, managerId: value }))}
        >
          <option value="">No manager</option>
          {managers.map((person) => (
            <option key={person.id} value={person.id}>
              {fullName(person)}
            </option>
          ))}
        </SelectField>
        <SelectField
          id="emp-status"
          label="Status"
          value={form.status}
          onChange={(value) => setForm((current) => ({ ...current, status: value as Draft['status'] }))}
        >
          <option value="ACTIVE">Active</option>
          <option value="DISABLED">Inactive</option>
        </SelectField>
        <TextField
          id="emp-joined"
          label="Date of joining"
          type="date"
          value={form.joinedOn}
          required={passwordRequired}
          onChange={(value) => setForm((current) => ({ ...current, joinedOn: value }))}
        />
        <TextField
          id="emp-email"
          label="Email"
          type="email"
          value={form.email}
          required
          disabled={emailLocked}
          onChange={(value) => setForm((current) => ({ ...current, email: value }))}
        />
        <PasswordField
          id="emp-password"
          label={passwordRequired ? 'Password' : 'New password'}
          value={form.password}
          required={passwordRequired}
          hint={
            passwordRequired
              ? 'At least 8 characters. Share it with the employee so they can sign in.'
              : 'Leave blank to keep the current password.'
          }
          onChange={(value) => setForm((current) => ({ ...current, password: value }))}
        />
        <TextField
          id="emp-mobile"
          label="Mobile number"
          value={form.mobileNumber}
          onChange={(value) => setForm((current) => ({ ...current, mobileNumber: value }))}
        />
        <TextField
          id="emp-emergency-name"
          label="Emergency contact name"
          value={form.emergencyContactName}
          onChange={(value) => setForm((current) => ({ ...current, emergencyContactName: value }))}
        />
        <TextField
          id="emp-emergency-number"
          label="Emergency contact number"
          value={form.emergencyContactNumber}
          onChange={(value) => setForm((current) => ({ ...current, emergencyContactNumber: value }))}
        />
        <TextField
          id="emp-father"
          label="Father's name"
          value={form.fatherName}
          onChange={(value) => setForm((current) => ({ ...current, fatherName: value }))}
        />
        <TextField
          id="emp-spouse"
          label="Spouse name"
          value={form.spouseName}
          onChange={(value) => setForm((current) => ({ ...current, spouseName: value }))}
        />
        <CheckField
          id="emp-self"
          label="Allow the employee to fill in their information"
          checked={form.allowSelfFill}
          onChange={(checked) => setForm((current) => ({ ...current, allowSelfFill: checked }))}
        />
      </div>
    ),
    position: (
      <div className="hr-grid">
        <fieldset className="hr-roles is-wide" disabled={roleChangesLocked}>
          <legend>Roles</legend>
          {roles.map((role) => (
            <label key={role.code} className="hr-role">
              <input
                type="checkbox"
                checked={form.roleCodes.includes(role.code)}
                onChange={() => onToggleRole(role.code)}
                disabled={roleChangesLocked}
              />
              <span>{role.name}</span>
            </label>
          ))}
        </fieldset>
        <SelectField
          id="emp-loc"
          label="Location"
          value={form.locationId}
          onChange={(value) => setForm((current) => ({ ...current, locationId: value }))}
        >
          <option value="">Unassigned</option>
          {org?.locations.map((location) => (
            <option key={location.id} value={location.id}>
              {location.name}
            </option>
          ))}
        </SelectField>
        <TextField
          id="emp-title"
          label="Designation"
          value={form.designation}
          onChange={(value) => setForm((current) => ({ ...current, designation: value }))}
        />
        <TextField
          id="emp-project"
          label="Project"
          value={form.project}
          onChange={(value) => setForm((current) => ({ ...current, project: value }))}
        />
        <SelectField
          id="emp-dept"
          label="Department"
          value={form.departmentId}
          onChange={(value) => setForm((current) => ({ ...current, departmentId: value, teamId: '' }))}
        >
          <option value="">Unassigned</option>
          {org?.departments.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </SelectField>
        <TextField
          id="emp-level"
          label="Level"
          value={form.level}
          onChange={(value) => setForm((current) => ({ ...current, level: value }))}
        />
        <SelectField
          id="emp-team"
          label="Team"
          value={form.teamId}
          hint={
            teams.length
              ? 'Every team is listed with its department. Choosing a team sets that department.'
              : 'No teams yet. Add a team in Organization, inside a department.'
          }
          onChange={(value) => {
            const team = teams.find((item) => item.id === value);
            setForm((current) => ({
              ...current,
              teamId: value,
              departmentId: team?.departmentId || current.departmentId,
            }));
          }}
        >
          <option value="">Unassigned</option>
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name} · {team.departmentName}
            </option>
          ))}
        </SelectField>
      </div>
    ),
    statutory: (
      <div className="hr-grid">
        <TextField
          id="emp-pan"
          label="PAN number"
          value={form.panNumber}
          onChange={(value) => setForm((current) => ({ ...current, panNumber: value.toUpperCase() }))}
        />
        <CheckField
          id="emp-pf"
          label="Include PF"
          checked={form.includePf}
          onChange={(checked) => setForm((current) => ({ ...current, includePf: checked }))}
        />
        {form.includePf ? (
          <>
            <TextField
              id="emp-pf-number"
              label="PF number"
              value={form.pfNumber}
              onChange={(value) => setForm((current) => ({ ...current, pfNumber: value }))}
            />
            <TextField
              id="emp-uan"
              label="UAN number"
              value={form.uanNumber}
              onChange={(value) => setForm((current) => ({ ...current, uanNumber: value }))}
            />
            <TextField
              id="emp-pf-excess"
              label="PF excess contribution"
              value={form.pfExcessContribution}
              onChange={(value) => setForm((current) => ({ ...current, pfExcessContribution: value }))}
            />
          </>
        ) : null}
        <CheckField
          id="emp-esi"
          label="Include ESI"
          checked={form.includeEsi}
          onChange={(checked) => setForm((current) => ({ ...current, includeEsi: checked }))}
        />
        <CheckField
          id="emp-lwf"
          label="Include LWF"
          checked={form.includeLwf}
          onChange={(checked) => setForm((current) => ({ ...current, includeLwf: checked }))}
        />
      </div>
    ),
    bank: (
      <div className="hr-grid">
        <TextField
          id="emp-bank"
          label="Bank name"
          value={form.bankName}
          required
          onChange={(value) => setForm((current) => ({ ...current, bankName: value }))}
        />
        <TextField
          id="emp-ifsc"
          label="IFSC code"
          value={form.ifscCode}
          required
          onChange={(value) => setForm((current) => ({ ...current, ifscCode: value.toUpperCase() }))}
        />
        <TextField
          id="emp-account"
          label="Bank account number"
          value={form.bankAccountNumber}
          required
          wide
          onChange={(value) => setForm((current) => ({ ...current, bankAccountNumber: value }))}
        />
      </div>
    ),
    salary: (
      <div className="hr-grid">
        <TextField
          id="emp-ctc"
          label="CTC per year"
          value={form.ctc}
          required
          onChange={(value) => setForm((current) => ({ ...current, ctc: value }))}
        />
        <TextField
          id="emp-insurance"
          label="Insurance this month"
          value={form.insurance}
          onChange={(value) => setForm((current) => ({ ...current, insurance: value }))}
        />
        <CalculatedSalary ctc={form.ctc} insurance={form.insurance} />
        <p className="hr-hint is-wide">Yearly rupees. 12 LPA is 1200000. One month of that CTC is the gross, then PF and insurance come off.</p>
      </div>
    ),
  };
}

function CalculatedSalary({ ctc, insurance }: { ctc: string; insurance: string }) {
  const pay = salaryFromCtc(amount(ctc) ?? 0);
  const cover = amount(insurance) ?? 0;
  const rows: Array<[string, number]> = [
    ['Basic this month', pay.basic],
    ['HRA this month', pay.hra],
    ['Statutory bonus this month', pay.statutoryBonus],
    ['Special allowance this month', pay.special],
    ['Leave encashment this month', pay.leaveEncashment],
    ['Gross this month', pay.gross],
    ['PF deducted', pay.pf],
    ['Insurance deducted', cover],
    ['Net this month', pay.gross - pay.pf - cover],
  ];
  return (
    <dl className="hr-pay-preview is-wide">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{money(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function CheckField({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="hr-check is-wide" htmlFor={id}>
      <input id={id} type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function TextField({
  id,
  label,
  value,
  onChange,
  type = 'text',
  required,
  disabled,
  wide,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  disabled?: boolean;
  wide?: boolean;
}) {
  return (
    <div className={`ess-field${wide ? ' is-wide' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type={type}
        value={value}
        required={required}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  required,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  hint: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="ess-field">
      <label htmlFor={id}>{label}</label>
      <div className="hr-password">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          value={value}
          required={required}
          minLength={required || value ? 8 : undefined}
          autoComplete="new-password"
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="hr-password-toggle"
          onClick={() => setShow((open) => !open)}
          aria-label={show ? 'Hide password' : 'Show password'}
        >
          {show ? 'Hide' : 'Show'}
        </button>
      </div>
      <p className="hr-hint">{hint}</p>
    </div>
  );
}

function SelectField({
  id,
  label,
  value,
  onChange,
  hint,
  children,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="ess-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        {children}
      </select>
      {hint ? <p className="hr-hint">{hint}</p> : null}
    </div>
  );
}

function Review({
  form,
  department,
  location,
  team,
  manager,
  roles,
}: {
  form: Draft;
  department: string;
  location: string;
  team: string;
  manager: string;
  roles: string;
}) {
  const pay = salaryFromCtc(amount(form.ctc) ?? 0);
  const groups: Array<[string, Array<[string, string]>]> = [
    [
      'Employee Details',
      [
        ['Name', fullName(form) || 'Not set'],
        ['Date of birth', form.dateOfBirth || 'Not set'],
        ['Aadhaar number', digits(form.aadhaarNumber) || 'Not set'],
        ['Gender', form.gender || 'Not set'],
        ['Reporting manager', manager],
        ['Status', form.status === 'ACTIVE' ? 'Active' : 'Inactive'],
        ['Date of joining', form.joinedOn || 'Not set'],
        ['Email', form.email.trim() || 'Not set'],
        ['Mobile number', digits(form.mobileNumber) || 'Not set'],
        ['Emergency contact name', form.emergencyContactName.trim() || 'Not set'],
        ['Emergency contact number', digits(form.emergencyContactNumber) || 'Not set'],
        ["Father's name", form.fatherName.trim() || 'Not set'],
        ['Spouse name', form.spouseName.trim() || 'Not set'],
        ['Employee can fill their information', form.allowSelfFill ? 'Yes' : 'No'],
        ['Password', 'Set on this account'],
      ],
    ],
    [
      'Employee Position',
      [
        ['Roles', roles || 'None'],
        ['Location', location],
        ['Designation', form.designation.trim() || 'Not set'],
        ['Project', form.project.trim() || 'Not set'],
        ['Department', department],
        ['Level', form.level.trim() || 'Not set'],
        ['Team', team],
      ],
    ],
    [
      'Statutory Info',
      [
        ['PAN number', form.panNumber.trim().toUpperCase() || 'Not set'],
        ['Include PF', form.includePf ? 'Yes' : 'No'],
        ...(form.includePf
          ? ([
              ['PF number', form.pfNumber.trim() || 'Not set'],
              ['UAN number', digits(form.uanNumber) || 'Not set'],
              ['PF excess contribution', form.pfExcessContribution.trim() ? rupees(form.pfExcessContribution) : 'Not set'],
            ] as Array<[string, string]>)
          : []),
        ['Include ESI', form.includeEsi ? 'Yes' : 'No'],
        ['Include LWF', form.includeLwf ? 'Yes' : 'No'],
      ],
    ],
    [
      'Bank Details',
      [
        ['Bank name', form.bankName.trim() || 'Not set'],
        ['IFSC code', form.ifscCode.trim().toUpperCase() || 'Not set'],
        ['Bank account number', form.bankAccountNumber.replace(/\s/g, '') || 'Not set'],
      ],
    ],
    [
      'Salary',
      [
        ['CTC per year', rupees(form.ctc)],
        ['Basic', money(pay.basic)],
        ['HRA', money(pay.hra)],
        ['Statutory bonus', money(pay.statutoryBonus)],
        ['Special allowance', money(pay.special)],
        ['Leave encashment', money(pay.leaveEncashment)],
        ['Gross', money(pay.gross)],
        ['PF', money(pay.pf)],
        ['Insurance', rupees(form.insurance)],
        ['Net', money(pay.gross - pay.pf - (amount(form.insurance) ?? 0))],
      ],
    ],
  ];
  return (
    <div className="hr-review-groups">
      {groups.map(([title, rows]) => (
        <section key={title}>
          <h4>{title}</h4>
          <ul className="hr-review">
            {rows.map(([label, value]) => (
              <li key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="hr-hint">The employee code is assigned when the account is created.</p>
    </div>
  );
}
