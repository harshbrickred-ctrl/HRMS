import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import { EmployeePhoto } from '../ess/components/EmployeePhoto';
import {
  assignableRoles,
  canAssignRole,
  rolesSeniorToActor,
} from './roleCatalog';
import {
  type HrEmployee,
  type HrEmployeeCreateInput,
  type HrOrg,
  type HrRole,
} from './hrApi';
import { useWorkforceApi } from './workforceClient';
import { showToast } from '../ui/toast';
import './hr-master.css';

type BulkRow = {
  key: string;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  designation: string;
  roleCodes: string;
  departmentName: string;
  locationName: string;
  phone: string;
  dateOfJoining: string;
  employmentType: string;
};

function emptyBulkRow(): BulkRow {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    designation: '',
    roleCodes: 'EMP',
    departmentName: '',
    locationName: '',
    phone: '',
    dateOfJoining: '',
    employmentType: '',
  };
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === ',') {
      row.push(cell.trim());
      cell = '';
      continue;
    }
    if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i += 1;
      row.push(cell.trim());
      cell = '';
      if (row.some((value) => value)) rows.push(row);
      row = [];
      continue;
    }
    cell += ch;
  }
  row.push(cell.trim());
  if (row.some((value) => value)) rows.push(row);
  return rows;
}

function bulkRowsFromCsv(text: string): BulkRow[] {
  const matrix = parseCsv(text);
  if (!matrix.length) return [];
  const header = matrix[0].map((cell) => cell.toLowerCase().replace(/\s+/g, ''));
  const looksLikeHeader =
    header.includes('firstname') ||
    header.includes('email') ||
    header.includes('lastname');
  const data = looksLikeHeader ? matrix.slice(1) : matrix;
  const indexOf = (...names: string[]) =>
    names.reduce((found, name) => (found >= 0 ? found : header.indexOf(name)), -1);

  return data.map((cells) => {
    const at = (names: string[], fallbackIndex: number) => {
      if (!looksLikeHeader) return cells[fallbackIndex] ?? '';
      const idx = indexOf(...names);
      return idx >= 0 ? cells[idx] ?? '' : '';
    };
    return {
      ...emptyBulkRow(),
      firstName: at(['firstname', 'first'], 0),
      lastName: at(['lastname', 'last'], 1),
      email: at(['email', 'workemail'], 2),
      password: at(['password'], 3),
      designation: at(['designation', 'title'], 4),
      roleCodes: at(['rolecodes', 'roles', 'role'], 5) || 'EMP',
      departmentName: at(['department', 'departmentname'], 6),
      locationName: at(['location', 'locationname'], 7),
      phone: at(['phone', 'mobile'], 8),
      dateOfJoining: at(['dateofjoining', 'joiningdate', 'doj'], 9),
      employmentType: at(['employmenttype', 'type'], 10),
    };
  });
}

const BULK_CSV_TEMPLATE = [
  'firstName,lastName,email,password,designation,roleCodes,department,location,phone,dateOfJoining,employmentType',
  'Asha,Patel,asha.patel@example.com,ChangeMe123!,Software Engineer,EMP,Engineering,Bangalore,9876543210,2026-04-01,Permanent',
  'Vikram,Shah,vikram.shah@example.com,ChangeMe123!,HR Executive,EMP,Human Resources,Mumbai,9876501234,2026-04-15,Probation',
].join('\n');

type Draft = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  designation: string;
  designationId: string;
  gradeId: string;
  levelId: string;
  employmentTypeId: string;
  roleCodes: string[];
  departmentId: string;
  locationId: string;
  teamId: string;
  managerId: string;
  status: 'ACTIVE' | 'DISABLED';
  dateOfBirth: string;
  gender: string;
  phone: string;
  dateOfJoining: string;
  probationDays: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  fatherName: string;
  spouseName: string;
  aadhaarNumber: string;
  employmentType: string;
  panNumber: string;
  pfIncluded: boolean;
  pfNumber: string;
  uanNumber: string;
  pfExcessMode: string;
  esiIncluded: boolean;
  esiNumber: string;
  lwfIncluded: boolean;
  paymentType: string;
  bankName: string;
  bankBranch: string;
  ifscCode: string;
  bankAccountNumber: string;
  basic: string;
  hra: string;
  specialAllowance: string;
  statutoryBonus: string;
  dailyAllowance: string;
  gratuity: string;
  leaveEncashment: string;
};

type StatusFilter = 'ALL' | 'ACTIVE' | 'DISABLED';

const STEPS = ['Basic', 'Position', 'Statutory', 'Payment', 'Review'] as const;

const STEP_COPY = [
  'Identity, contact, and joining details for the employee.',
  'Organization placement, employment type, and account access.',
  'India statutory identifiers — PAN, PF, ESI, and LWF.',
  'Payment mode and bank account for salary credit.',
  'Check the record, then create the account.',
];

const emptyDraft = (): Draft => ({
  firstName: '',
  lastName: '',
  email: '',
  password: '',
  designation: '',
  designationId: '',
  gradeId: '',
  levelId: '',
  employmentTypeId: '',
  roleCodes: ['EMP'],
  departmentId: '',
  locationId: '',
  teamId: '',
  managerId: '',
  status: 'ACTIVE',
  dateOfBirth: '',
  gender: '',
  phone: '',
  dateOfJoining: '',
  probationDays: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
  fatherName: '',
  spouseName: '',
  aadhaarNumber: '',
  employmentType: '',
  panNumber: '',
  pfIncluded: false,
  pfNumber: '',
  uanNumber: '',
  pfExcessMode: '',
  esiIncluded: false,
  esiNumber: '',
  lwfIncluded: false,
  paymentType: 'BANK_TRANSFER',
  bankName: '',
  bankBranch: '',
  ifscCode: '',
  bankAccountNumber: '',
  basic: '',
  hra: '',
  specialAllowance: '',
  statutoryBonus: '',
  dailyAllowance: '',
  gratuity: '',
  leaveEncashment: '',
});

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong';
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
    designationId: person.designationId ?? '',
    gradeId: person.gradeId ?? '',
    levelId: person.levelId ?? '',
    employmentTypeId: person.employmentTypeId ?? '',
    roleCodes: person.roles,
    departmentId: person.departmentId ?? '',
    locationId: person.locationId ?? '',
    teamId: person.teamId ?? '',
    managerId: person.managerId ?? '',
    status: person.status,
    dateOfBirth: person.dateOfBirth ?? '',
    gender: person.gender ?? '',
    phone: person.phone ?? '',
    dateOfJoining: person.dateOfJoining ?? '',
    probationDays: person.probationDays != null ? String(person.probationDays) : '',
    emergencyContactName: person.emergencyContactName ?? '',
    emergencyContactPhone: person.emergencyContactPhone ?? '',
    fatherName: person.fatherName ?? '',
    spouseName: person.spouseName ?? '',
    aadhaarNumber: person.aadhaarNumber ?? '',
    employmentType: person.employmentType ?? '',
    panNumber: person.panNumber ?? '',
    pfIncluded: person.pfIncluded ?? false,
    pfNumber: person.pfNumber ?? '',
    uanNumber: person.uanNumber ?? '',
    pfExcessMode: person.pfExcessMode ?? '',
    esiIncluded: person.esiIncluded ?? false,
    esiNumber: person.esiNumber ?? '',
    lwfIncluded: person.lwfIncluded ?? false,
    paymentType: person.paymentType || 'BANK_TRANSFER',
    bankName: person.bankName ?? '',
    bankBranch: person.bankBranch ?? '',
    ifscCode: person.ifscCode ?? '',
    bankAccountNumber: person.bankAccountNumber ?? '',
    basic: person.salary ? String(person.salary.basic) : '',
    hra: person.salary ? String(person.salary.hra) : '',
    specialAllowance: person.salary ? String(person.salary.special) : '',
    statutoryBonus: person.salary ? String(person.salary.statutoryBonus) : '',
    dailyAllowance: person.salary ? String(person.salary.dailyAllowance) : '',
    gratuity: person.salary ? String(person.salary.gratuity) : '',
    leaveEncashment: person.salary ? String(person.salary.leaveEncashment) : '',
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
  const fields: Array<[string, string]> = [
    ['Basic salary', form.basic],
    ['HRA', form.hra],
    ['Special allowance', form.specialAllowance],
    ['Statutory bonus', form.statutoryBonus],
    ['Daily allowance', form.dailyAllowance],
    ['Gratuity', form.gratuity],
    ['Leave encashment', form.leaveEncashment],
  ];
  for (const [label, raw] of fields) {
    if (raw.trim() && amount(raw) == null) return `${label} must be a whole number of rupees.`;
  }
  if (required && (amount(form.basic) ?? 0) <= 0) return 'Enter basic salary.';
  return null;
}

function bankPayload(form: Draft) {
  return {
    paymentType: form.paymentType || 'BANK_TRANSFER',
    bankName: form.bankName.trim(),
    bankBranch: form.bankBranch.trim(),
    ifscCode: form.ifscCode.trim().toUpperCase(),
    bankAccountNumber: form.bankAccountNumber.replace(/\s/g, ''),
  };
}

function payPayload(form: Draft) {
  return {
    ...bankPayload(form),
    basic: amount(form.basic) ?? 0,
    hra: amount(form.hra) ?? 0,
    specialAllowance: amount(form.specialAllowance) ?? 0,
    statutoryBonus: amount(form.statutoryBonus) ?? 0,
    dailyAllowance: amount(form.dailyAllowance) ?? 0,
    gratuity: amount(form.gratuity) ?? 0,
    leaveEncashment: amount(form.leaveEncashment) ?? 0,
  };
}

function masterPayload(form: Draft) {
  return {
    dateOfBirth: form.dateOfBirth || null,
    gender: form.gender,
    phone: form.phone.trim(),
    dateOfJoining: form.dateOfJoining || null,
    probationDays: form.probationDays.trim() ? amount(form.probationDays) : null,
    emergencyContactName: form.emergencyContactName.trim(),
    emergencyContactPhone: form.emergencyContactPhone.trim(),
    fatherName: form.fatherName.trim(),
    spouseName: form.spouseName.trim(),
    aadhaarNumber: form.aadhaarNumber.replace(/\s/g, ''),
    employmentType: form.employmentType,
    panNumber: form.panNumber.trim().toUpperCase(),
    pfIncluded: form.pfIncluded,
    pfNumber: form.pfNumber.trim(),
    uanNumber: form.uanNumber.trim(),
    pfExcessMode: form.pfExcessMode,
    esiIncluded: form.esiIncluded,
    esiNumber: form.esiNumber.trim(),
    lwfIncluded: form.lwfIncluded,
  };
}

function personError(form: Draft, editing: boolean) {
  if (!form.firstName.trim() || !form.lastName.trim()) return 'Enter a first and last name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return 'Enter a valid work email.';
  if (!editing && form.password.length < 8) return 'Password must be at least 8 characters.';
  if (editing && form.password && form.password.length < 8) {
    return 'A new password must be at least 8 characters.';
  }
  if (form.panNumber.trim() && !/^[A-Z]{5}[0-9]{4}[A-Z]$/i.test(form.panNumber.trim())) {
    return 'Enter a valid PAN (AAAAA9999A).';
  }
  if (form.uanNumber.trim() && !/^\d{12}$/.test(form.uanNumber.trim())) {
    return 'UAN must be 12 digits.';
  }
  if (form.aadhaarNumber.replace(/\s/g, '') && !/^\d{12}$/.test(form.aadhaarNumber.replace(/\s/g, ''))) {
    return 'Aadhaar must be 12 digits.';
  }
  return null;
}

function accessError(form: Draft) {
  if (!form.roleCodes.length) return 'Choose at least one role.';
  return null;
}

function statutoryError(form: Draft) {
  if (form.panNumber.trim() && !/^[A-Z]{5}[0-9]{4}[A-Z]$/i.test(form.panNumber.trim())) {
    return 'Enter a valid PAN (AAAAA9999A).';
  }
  if (form.pfIncluded && form.uanNumber.trim() && !/^\d{12}$/.test(form.uanNumber.trim())) {
    return 'UAN must be 12 digits.';
  }
  return null;
}

export function HrEmployeesPage() {
  const { user } = useAuth();
  const {
    fetchHrOrg,
    fetchHrRoles,
    fetchHrEmployees,
    createHrEmployee,
    createHrEmployeesBulk,
    updateHrEmployee,
    uploadHrPhoto,
    clearHrPhoto,
  } = useWorkforceApi();
  const [org, setOrg] = useState<HrOrg | null>(null);
  const [roles, setRoles] = useState<HrRole[]>([]);
  const [employees, setEmployees] = useState<HrEmployee[]>([]);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<'directory' | 'add' | 'bulk' | 'record' | 'edit'>('directory');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<Draft>(emptyDraft);
  const [baseline, setBaseline] = useState('');
  const [step, setStep] = useState(0);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoCleared, setPhotoCleared] = useState(false);
  const [bulkRows, setBulkRows] = useState<BulkRow[]>(() => [emptyBulkRow(), emptyBulkRow(), emptyBulkRow()]);
  const [bulkDefaultPassword, setBulkDefaultPassword] = useState('ChangeMe123!');
  const [query, setQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [teamFilter, setTeamFilter] = useState('');
  const [gradeFilter, setGradeFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [designationFilter, setDesignationFilter] = useState('');
  const [employmentTypeFilter, setEmploymentTypeFilter] = useState('');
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

  function clearPhotoSelection() {
    setPhotoFile(null);
    setPhotoPreview((current) => {
      if (current.startsWith('blob:')) URL.revokeObjectURL(current);
      return '';
    });
  }

  function choosePhoto(file: File | null) {
    if (!file) {
      setPhotoCleared(true);
      clearPhotoSelection();
      return;
    }
    if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) {
      setError('Use a PNG, JPG, or WEBP photo.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Photo must be 2 MB or smaller.');
      return;
    }
    setError(null);
    setPhotoCleared(false);
    setPhotoPreview((current) => {
      if (current.startsWith('blob:')) URL.revokeObjectURL(current);
      return URL.createObjectURL(file);
    });
    setPhotoFile(file);
  }

  function openDirectory() {
    setMode('directory');
    setSelectedId(null);
    setError(null);
    setPhotoCleared(false);
    clearPhotoSelection();
  }

  function startAdd() {
    const next = emptyDraft();
    remember(next);
    setSelectedId(null);
    setStep(0);
    setError(null);
    setMessage(null);
    setPhotoCleared(false);
    clearPhotoSelection();
    setMode('add');
  }

  function startBulk() {
    setSelectedId(null);
    setError(null);
    setMessage(null);
    setBulkRows([emptyBulkRow(), emptyBulkRow(), emptyBulkRow()]);
    setMode('bulk');
  }

  function startRecord(person: HrEmployee) {
    remember(draftFrom(person));
    setSelectedId(person.id);
    setError(null);
    setMessage(null);
    setPhotoFile(null);
    setPhotoCleared(false);
    setPhotoPreview((current) => {
      if (current.startsWith('blob:')) URL.revokeObjectURL(current);
      return person.photo || '';
    });
    setMode('record');
  }

  function startEdit() {
    if (!selected) return;
    remember(draftFrom(selected));
    setPhotoFile(null);
    setPhotoCleared(false);
    setPhotoPreview(selected.photo || '');
    setError(null);
    setMessage(null);
    setMode('edit');
  }

  function cancelEdit() {
    if (!selected) {
      openDirectory();
      return;
    }
    if (!confirmLeave('Leave without saving changes to this member?')) return;
    startRecord(selected);
  }

  function jobPayload() {
    const designationName =
      org?.designations.find((item) => item.id === form.designationId)?.name ?? form.designation.trim();
    const employmentTypeName =
      org?.employmentTypes.find((item) => item.id === form.employmentTypeId)?.name ??
      form.employmentType.trim();
    return {
      gradeId: form.gradeId || null,
      levelId: form.levelId || null,
      designationId: form.designationId || null,
      employmentTypeId: form.employmentTypeId || null,
      designation: designationName,
      employmentType: employmentTypeName,
    };
  }

  async function applyPhoto(employeeId: string) {
    if (!photoFile) return null;
    return uploadHrPhoto(employeeId, photoFile);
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
        ? personError(form, false)
        : step === 1
          ? accessError(form)
          : step === 2
            ? statutoryError(form)
            : step === 3
              ? bankError(form, true)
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
      personError(form, false) ??
      accessError(form) ??
      statutoryError(form) ??
      bankError(form, true);
    if (problem) {
      setError(problem);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const job = jobPayload();
      let created = await createHrEmployee({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        password: form.password,
        roleCodes: form.roleCodes,
        departmentId: form.departmentId || undefined,
        locationId: form.locationId || undefined,
        teamId: form.teamId || undefined,
        managerId: form.managerId || undefined,
        status: form.status,
        ...masterPayload(form),
        ...bankPayload(form),
        ...job,
      });
      if (photoFile) {
        created = (await applyPhoto(created.id)) ?? created;
      }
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

  function resolveNamedId(
    name: string,
    rows: Array<{ id: string; name: string }> | undefined,
  ) {
    const needle = name.trim().toLowerCase();
    if (!needle) return undefined;
    return rows?.find((row) => row.name.toLowerCase() === needle)?.id;
  }

  function bulkPayload(row: BulkRow): HrEmployeeCreateInput | string {
    const firstName = row.firstName.trim();
    const lastName = row.lastName.trim();
    const email = row.email.trim().toLowerCase();
    const password = row.password.trim() || bulkDefaultPassword.trim();
    const designation = row.designation.trim();
    const roleCodes = row.roleCodes
      .split(/[;,|]/)
      .map((code) => code.trim().toUpperCase())
      .filter(Boolean);
    if (!firstName || !lastName) return 'First and last name are required.';
    if (!email || !email.includes('@')) return 'A valid work email is required.';
    if (password.length < 8) return 'Password must be at least 8 characters.';
    if (!designation) return 'Designation is required.';
    if (!roleCodes.length) return 'At least one role is required.';
    const departmentId = resolveNamedId(row.departmentName, org?.departments);
    if (row.departmentName.trim() && !departmentId) {
      return `Unknown department "${row.departmentName.trim()}".`;
    }
    const locationId = resolveNamedId(row.locationName, org?.locations);
    if (row.locationName.trim() && !locationId) {
      return `Unknown location "${row.locationName.trim()}".`;
    }
    return {
      firstName,
      lastName,
      email,
      password,
      designation,
      roleCodes,
      departmentId,
      locationId,
      phone: row.phone.trim() || undefined,
      dateOfJoining: row.dateOfJoining || undefined,
      employmentType: row.employmentType.trim() || undefined,
      status: 'ACTIVE',
      paymentType: 'BANK_TRANSFER',
      basic: 0,
      hra: 0,
      specialAllowance: 0,
      statutoryBonus: 0,
      dailyAllowance: 0,
      gratuity: 0,
      leaveEncashment: 0,
    };
  }

  async function createBulkAccounts() {
    const filled = bulkRows.filter(
      (row) =>
        row.firstName.trim() ||
        row.lastName.trim() ||
        row.email.trim() ||
        row.designation.trim(),
    );
    if (!filled.length) {
      setError('Add at least one employee row.');
      return;
    }
    const payloads: HrEmployeeCreateInput[] = [];
    for (let index = 0; index < filled.length; index += 1) {
      const result = bulkPayload(filled[index]);
      if (typeof result === 'string') {
        setError(`Row ${index + 1}: ${result}`);
        return;
      }
      payloads.push(result);
    }
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      const result = await createHrEmployeesBulk(payloads);
      await reload();
      const summary = `Created ${result.createdCount} of ${payloads.length} employees.`;
      if (result.errorCount) {
        const detail = result.errors
          .slice(0, 3)
          .map((item) => `${item.email || `row ${item.index + 1}`}: ${item.message}`)
          .join(' · ');
        setError(`${summary} ${result.errorCount} failed. ${detail}`);
      } else {
        setMessage(summary);
        showToast(summary);
        openDirectory();
      }
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function saveRecord(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    const problem = personError(form, true) ?? bankError(form, false) ?? salaryError(form, false) ?? accessError(form);
    if (problem) {
      setError(problem);
      setMessage(null);
      return;
    }
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      const job = jobPayload();
      let updated = await updateHrEmployee(selected.id, {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        ...(roleChangesLocked ? {} : { roleCodes: form.roleCodes }),
        ...placement(),
        status: form.status,
        password: form.password.trim() || undefined,
        ...masterPayload(form),
        ...payPayload(form),
        ...job,
      });
      if (photoFile) {
        updated = (await applyPhoto(selected.id)) ?? updated;
      } else if (photoCleared) {
        updated = await clearHrPhoto(selected.id);
      }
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
        if (locationFilter && person.locationId !== locationFilter) return false;
        if (teamFilter && person.teamId !== teamFilter) return false;
        if (gradeFilter && person.gradeId !== gradeFilter) return false;
        if (levelFilter && person.levelId !== levelFilter) return false;
        if (designationFilter && person.designationId !== designationFilter) return false;
        if (employmentTypeFilter && person.employmentTypeId !== employmentTypeFilter) return false;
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
          person.gradeName ?? '',
          person.levelName ?? '',
          person.employmentType ?? '',
        ]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => fullName(a).localeCompare(fullName(b)));
  }, [
    departmentFilter,
    designationFilter,
    employees,
    employmentTypeFilter,
    gradeFilter,
    incompleteOnly,
    levelFilter,
    locationFilter,
    query,
    statusFilter,
    teamFilter,
  ]);

  const activeCount = employees.filter((person) => person.status === 'ACTIVE').length;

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
    emailLocked: mode === 'edit' || mode === 'record',
    passwordRequired: mode === 'add',
    photoPreview,
    onPhotoChange: choosePhoto,
    onToggleRole: toggleRole,
  });

  if (mode === 'bulk') {
    return (
      <div className="hr-master admin-page">
        <div className="hr-flow hr-flow-wide">
          <div className="hr-flow-head">
            <button type="button" className="ess-btn" onClick={openDirectory}>
              Back to directory
            </button>
            <h1>Add multiple employees</h1>
            <p className="hr-flow-copy">
              Paste or upload a CSV, or fill the table. Photos can be added on each employee record after create.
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
          <section className="hr-panel">
            <div className="hr-bulk-toolbar">
              <label className="ess-field">
                <span>Default password</span>
                <input
                  type="text"
                  value={bulkDefaultPassword}
                  onChange={(event) => setBulkDefaultPassword(event.target.value)}
                  placeholder="Used when a row password is blank"
                />
              </label>
              <label className="ess-btn">
                Import CSV
                <input
                  type="file"
                  accept=".csv,text/csv"
                  hidden
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (!file) return;
                    void file.text().then((text) => {
                      const rows = bulkRowsFromCsv(text);
                      if (!rows.length) {
                        setError('No employee rows found in that CSV.');
                        return;
                      }
                      setError(null);
                      setBulkRows(rows);
                    });
                  }}
                />
              </label>
              <button
                type="button"
                className="ess-btn"
                onClick={() => {
                  const blob = new Blob([BULK_CSV_TEMPLATE], { type: 'text/csv;charset=utf-8' });
                  const url = URL.createObjectURL(blob);
                  const anchor = document.createElement('a');
                  anchor.href = url;
                  anchor.download = 'peopleos-employees-template.csv';
                  anchor.click();
                  URL.revokeObjectURL(url);
                }}
              >
                Download template
              </button>
              <button
                type="button"
                className="ess-btn"
                onClick={() => setBulkRows((current) => [...current, emptyBulkRow()])}
              >
                Add row
              </button>
            </div>
            <div className="hr-bulk-table-wrap">
              <table className="hr-bulk-table">
                <thead>
                  <tr>
                    <th>First name</th>
                    <th>Last name</th>
                    <th>Email</th>
                    <th>Password</th>
                    <th>Designation</th>
                    <th>Roles</th>
                    <th>Department</th>
                    <th>Location</th>
                    <th>Phone</th>
                    <th>Join date</th>
                    <th>Type</th>
                    <th aria-label="Remove" />
                  </tr>
                </thead>
                <tbody>
                  {bulkRows.map((row, index) => (
                    <tr key={row.key}>
                      {(
                        [
                          ['firstName', 'text'],
                          ['lastName', 'text'],
                          ['email', 'email'],
                          ['password', 'text'],
                          ['designation', 'text'],
                          ['roleCodes', 'text'],
                          ['departmentName', 'text'],
                          ['locationName', 'text'],
                          ['phone', 'text'],
                          ['dateOfJoining', 'date'],
                          ['employmentType', 'text'],
                        ] as const
                      ).map(([field, type]) => (
                        <td key={field}>
                          <input
                            type={type}
                            value={row[field]}
                            aria-label={`${field} row ${index + 1}`}
                            onChange={(event) => {
                              const value = event.target.value;
                              setBulkRows((current) =>
                                current.map((item) =>
                                  item.key === row.key ? { ...item, [field]: value } : item,
                                ),
                              );
                            }}
                          />
                        </td>
                      ))}
                      <td>
                        <button
                          type="button"
                          className="ess-btn"
                          disabled={bulkRows.length <= 1}
                          onClick={() =>
                            setBulkRows((current) => current.filter((item) => item.key !== row.key))
                          }
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="hr-hint">
              Department and location must match existing org names. Roles are comma-separated codes (e.g. EMP,MGR).
            </p>
          </section>
          <div className="hr-flow-actions">
            <button type="button" className="ess-btn" onClick={openDirectory}>
              Cancel
            </button>
            <button
              type="button"
              className="ess-btn ess-btn-primary"
              disabled={submitting}
              onClick={() => void createBulkAccounts()}
            >
              {submitting ? 'Creating…' : `Create ${bulkRows.length} accounts`}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'add') {
    return (
      <div className="hr-master admin-page">
        <form
          className="hr-flow hr-flow-wide"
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
              className="ess-btn"
              onClick={() => {
                if (confirmLeave('Leave this new member without creating the account?')) openDirectory();
              }}
            >
              Back to directory
            </button>
            <h1>Add employee</h1>
            <p className="hr-flow-copy">{STEP_COPY[step]}</p>
          </div>
          <ol className="hr-steps">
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
                  <span className="hr-step-index">Step {index + 1}</span>
                  <span className="hr-step-label">{label}</span>
                </button>
              </li>
            ))}
          </ol>
          <div className="hr-flow-body">
          <section className="hr-panel" aria-label={STEPS[step]}>
            {error ? (
              <p className="hr-alert" role="alert">
                {error}
              </p>
            ) : null}
            {step === 0 ? fields.basic : null}
            {step === 1 ? (
              <>
                {fields.placement}
                <div className="hr-section-gap">{fields.access}</div>
              </>
            ) : null}
            {step === 2 ? fields.statutory : null}
            {step === 3 ? fields.bank : null}
            {step === 4 ? (
              <Review
                form={form}
                department={labelOf(form.departmentId, org?.departments)}
                location={labelOf(form.locationId, org?.locations)}
                team={labelOf(form.teamId, org?.teams)}
                grade={labelOf(form.gradeId, org?.grades)}
                level={labelOf(form.levelId, org?.levels)}
                manager={
                  managers.find((person) => person.id === form.managerId)
                    ? fullName(managers.find((person) => person.id === form.managerId)!)
                    : 'No manager'
                }
                roles={roleNames(form.roleCodes)}
                hasPhoto={Boolean(photoFile || photoPreview)}
              />
            ) : null}
          </section>
          <aside className="hr-preview" aria-label="Employee preview">
            <p className="hr-preview-label">Preview</p>
            <EmployeePhoto
              src={photoPreview}
              name={fullName(form) || 'New employee'}
              size="lg"
            />
            <strong>{fullName(form) || 'New employee'}</strong>
            <span>{form.designation || 'Designation pending'}</span>
            <span>{form.email || 'Work email pending'}</span>
            <span>{labelOf(form.departmentId, org?.departments)}</span>
            <span>{form.dateOfJoining ? `Joins ${form.dateOfJoining}` : 'Join date pending'}</span>
            <span>{form.employmentType || 'Employment type pending'}</span>
            <span>{photoFile ? 'Photo ready to upload' : photoPreview ? 'Photo attached' : 'No photo yet'}</span>
          </aside>
          </div>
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
        </form>
      </div>
    );
  }

  if (mode === 'record' && selected) {
    const viewRows: Array<[string, string]> = [
      ['Employee code', selected.employeeCode],
      ['Email', selected.email],
      ['Phone', selected.phone || 'Not set'],
      ['Status', selected.status === 'ACTIVE' ? 'Active' : 'Inactive'],
      ['Date of birth', selected.dateOfBirth || 'Not set'],
      ['Gender', selected.gender || 'Not set'],
      ['Join date', selected.dateOfJoining || 'Not set'],
      ['Designation', selected.designation || 'Not set'],
      ['Grade', selected.gradeName || 'Not set'],
      ['Level', selected.levelName || 'Not set'],
      ['Employment type', selected.employmentType || 'Not set'],
      ['Department', selected.departmentName || 'Unassigned'],
      ['Location', selected.locationName || 'Unassigned'],
      ['Team', selected.teamName || 'Unassigned'],
      ['Manager', selected.managerName || 'No manager'],
      ['Roles', selected.roles.join(', ') || 'None'],
      ['PAN', selected.panNumber || 'Not set'],
      ['PF', selected.pfIncluded ? selected.pfNumber || 'Included' : 'Not included'],
      ['ESI', selected.esiIncluded ? selected.esiNumber || 'Included' : 'Not included'],
      ['Payment', selected.paymentType || 'BANK_TRANSFER'],
      ['Bank', selected.bankName || 'Not set'],
      [
        'Basic salary',
        selected.salary ? `₹${selected.salary.basic.toLocaleString('en-IN')}` : 'Not set',
      ],
    ];
    return (
      <div className="hr-master">
        <div className="hr-record">
          <div className="hr-record-head">
            <button type="button" className="ess-btn" onClick={openDirectory}>
              Back to directory
            </button>
            <div className="hr-record-identity">
              <EmployeePhoto src={selected.photo} name={fullName(selected)} size="xl" />
              <div>
                <h2>{fullName(selected)}</h2>
                <p className="hr-record-meta">
                  {selected.employeeCode}
                  {selected.designation ? ` · ${selected.designation}` : ''}
                  {selected.email ? ` · ${selected.email}` : ''}
                </p>
              </div>
            </div>
            <button type="button" className="ess-btn ess-btn-primary" onClick={startEdit}>
              Edit profile
            </button>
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
          <section className="hr-panel hr-section">
            <h3>Profile</h3>
            <ul className="hr-review">
              {viewRows.map(([label, value]) => (
                <li key={label}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    );
  }

  if (mode === 'edit' && selected) {
    return (
      <div className="hr-master">
        <form className="hr-record" noValidate onSubmit={(event) => void saveRecord(event)}>
          <div className="hr-record-head">
            <button type="button" className="ess-btn" onClick={cancelEdit}>
              Cancel edit
            </button>
            <h2>Edit {fullName(form) || fullName(selected)}</h2>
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
          <div className="hr-sections">
            <section className="hr-panel hr-section">
              <h3>Basic information</h3>
              {fields.basic}
            </section>
            <section className="hr-panel hr-section">
              <h3>Position</h3>
              {fields.placement}
            </section>
            <section className="hr-panel hr-section">
              <h3>Statutory</h3>
              {fields.statutory}
            </section>
            <section className="hr-panel hr-section">
              <h3>Payment</h3>
              {fields.bank}
              <div className="hr-section-gap">{fields.salary}</div>
            </section>
            <section className="hr-panel hr-section">
              <h3>Access</h3>
              {fields.access}
            </section>
          </div>
          <div className="hr-record-actions">
            <button type="button" className="ess-btn" onClick={cancelEdit}>
              Cancel
            </button>
            <div className="hr-record-actions-end">
              <button type="submit" className="ess-btn ess-btn-primary" disabled={submitting}>
                {submitting ? 'Saving…' : 'Save member'}
              </button>
            </div>
          </div>
        </form>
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
          <button type="button" className="ess-btn" onClick={startBulk}>
            Add many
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
        <select
          value={locationFilter}
          onChange={(event) => setLocationFilter(event.target.value)}
          aria-label="Filter by location"
        >
          <option value="">All locations</option>
          {org?.locations.map((location) => (
            <option key={location.id} value={location.id}>
              {location.name}
            </option>
          ))}
        </select>
        <select
          value={teamFilter}
          onChange={(event) => setTeamFilter(event.target.value)}
          aria-label="Filter by team"
        >
          <option value="">All teams</option>
          {org?.teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name} · {team.departmentName}
            </option>
          ))}
        </select>
        <select
          value={gradeFilter}
          onChange={(event) => setGradeFilter(event.target.value)}
          aria-label="Filter by grade"
        >
          <option value="">All grades</option>
          {(org?.grades ?? []).map((grade) => (
            <option key={grade.id} value={grade.id}>
              {grade.name}
            </option>
          ))}
        </select>
        <select
          value={levelFilter}
          onChange={(event) => setLevelFilter(event.target.value)}
          aria-label="Filter by level"
        >
          <option value="">All levels</option>
          {(org?.levels ?? []).map((level) => (
            <option key={level.id} value={level.id}>
              {level.name}
            </option>
          ))}
        </select>
        <select
          value={designationFilter}
          onChange={(event) => setDesignationFilter(event.target.value)}
          aria-label="Filter by designation"
        >
          <option value="">All designations</option>
          {(org?.designations ?? []).map((designation) => (
            <option key={designation.id} value={designation.id}>
              {designation.name}
            </option>
          ))}
        </select>
        <select
          value={employmentTypeFilter}
          onChange={(event) => setEmploymentTypeFilter(event.target.value)}
          aria-label="Filter by employment type"
        >
          <option value="">All employment types</option>
          {(org?.employmentTypes ?? []).map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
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
  photoPreview,
  onPhotoChange,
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
  photoPreview: string;
  onPhotoChange: (file: File | null) => void;
  onToggleRole: (code: string) => void;
}) {
  return {
    basic: (
      <div className="hr-grid">
        <div className="hr-photo-field is-wide">
          <EmployeePhoto
            src={photoPreview}
            name={fullName(form) || 'Employee'}
            size="xl"
          />
          <div className="hr-photo-actions">
            <p className="hr-photo-label">Employee photo</p>
            <p className="hr-hint">PNG, JPG, or WEBP up to 2 MB. Shown on directory and profile.</p>
            <div className="hr-photo-buttons">
              <label className="ess-btn ess-btn-primary">
                {photoPreview ? 'Change photo' : 'Upload photo'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  onChange={(event) => {
                    onPhotoChange(event.target.files?.[0] ?? null);
                    event.target.value = '';
                  }}
                />
              </label>
              {photoPreview ? (
                <button type="button" className="ess-btn" onClick={() => onPhotoChange(null)}>
                  Remove
                </button>
              ) : null}
            </div>
          </div>
        </div>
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
          id="emp-email"
          label="Work email"
          type="email"
          value={form.email}
          required
          disabled={emailLocked}
          wide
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
          id="emp-dob"
          label="Date of birth"
          type="date"
          value={form.dateOfBirth}
          onChange={(value) => setForm((current) => ({ ...current, dateOfBirth: value }))}
        />
        <SelectField
          id="emp-gender"
          label="Gender"
          value={form.gender}
          onChange={(value) => setForm((current) => ({ ...current, gender: value }))}
        >
          <option value="">Select</option>
          <option value="Male">Male</option>
          <option value="Female">Female</option>
          <option value="Others">Others</option>
        </SelectField>
        <TextField
          id="emp-phone"
          label="Mobile number"
          value={form.phone}
          onChange={(value) => setForm((current) => ({ ...current, phone: value }))}
        />
        <TextField
          id="emp-aadhaar"
          label="Aadhaar number"
          value={form.aadhaarNumber}
          onChange={(value) => setForm((current) => ({ ...current, aadhaarNumber: value }))}
        />
        <TextField
          id="emp-join"
          label="Date of joining"
          type="date"
          value={form.dateOfJoining}
          onChange={(value) => setForm((current) => ({ ...current, dateOfJoining: value }))}
        />
        <TextField
          id="emp-probation"
          label="Probation days"
          value={form.probationDays}
          onChange={(value) => setForm((current) => ({ ...current, probationDays: value }))}
        />
        <TextField
          id="emp-emergency-name"
          label="Emergency contact name"
          value={form.emergencyContactName}
          onChange={(value) => setForm((current) => ({ ...current, emergencyContactName: value }))}
        />
        <TextField
          id="emp-emergency-phone"
          label="Emergency contact number"
          value={form.emergencyContactPhone}
          onChange={(value) => setForm((current) => ({ ...current, emergencyContactPhone: value }))}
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
      </div>
    ),
    placement: (
      <div className="hr-grid">
        <SelectField
          id="emp-title"
          label="Designation"
          value={form.designationId}
          onChange={(value) => {
            const name = org?.designations.find((item) => item.id === value)?.name ?? '';
            setForm((current) => ({
              ...current,
              designationId: value,
              designation: name,
            }));
          }}
        >
          <option value="">Select</option>
          {(org?.designations ?? []).map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          id="emp-grade"
          label="Grade"
          value={form.gradeId}
          onChange={(value) => setForm((current) => ({ ...current, gradeId: value }))}
        >
          <option value="">Select</option>
          {(org?.grades ?? []).map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          id="emp-level"
          label="Level"
          value={form.levelId}
          onChange={(value) => setForm((current) => ({ ...current, levelId: value }))}
        >
          <option value="">Select</option>
          {(org?.levels ?? []).map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          id="emp-employment"
          label="Employment type"
          value={form.employmentTypeId}
          onChange={(value) => {
            const name = org?.employmentTypes.find((item) => item.id === value)?.name ?? '';
            setForm((current) => ({
              ...current,
              employmentTypeId: value,
              employmentType: name,
            }));
          }}
        >
          <option value="">Select</option>
          {(org?.employmentTypes ?? []).map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </SelectField>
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
        <SelectField
          id="emp-manager"
          label="Manager"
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
        <label className="hr-check is-wide">
          <input
            type="checkbox"
            checked={form.pfIncluded}
            onChange={(event) => setForm((current) => ({ ...current, pfIncluded: event.target.checked }))}
          />
          Include PF
        </label>
        {form.pfIncluded ? (
          <>
            <TextField
              id="emp-pf"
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
            <SelectField
              id="emp-pf-excess"
              label="PF excess contribution"
              value={form.pfExcessMode}
              onChange={(value) => setForm((current) => ({ ...current, pfExcessMode: value }))}
            >
              <option value="">Select</option>
              <option value="CEILING">
                Employee &amp; Employer 12% within wage ceiling (max ₹1800)
              </option>
              <option value="EXCESS">Employee 12% over wage ceiling (in excess of ₹1800)</option>
            </SelectField>
          </>
        ) : null}
        <label className="hr-check is-wide">
          <input
            type="checkbox"
            checked={form.esiIncluded}
            onChange={(event) => setForm((current) => ({ ...current, esiIncluded: event.target.checked }))}
          />
          Include ESI
        </label>
        {form.esiIncluded ? (
          <TextField
            id="emp-esi"
            label="ESI number"
            value={form.esiNumber}
            onChange={(value) => setForm((current) => ({ ...current, esiNumber: value }))}
          />
        ) : null}
        <label className="hr-check is-wide">
          <input
            type="checkbox"
            checked={form.lwfIncluded}
            onChange={(event) => setForm((current) => ({ ...current, lwfIncluded: event.target.checked }))}
          />
          Include LWF
        </label>
      </div>
    ),
    bank: (
      <div className="hr-grid">
        <SelectField
          id="emp-pay-type"
          label="Payment type"
          value={form.paymentType}
          onChange={(value) => setForm((current) => ({ ...current, paymentType: value }))}
        >
          <option value="BANK_TRANSFER">Bank Transfer</option>
          <option value="CHEQUE">Cheque</option>
          <option value="CASH">Cash</option>
        </SelectField>
        <TextField
          id="emp-bank"
          label="Bank name"
          value={form.bankName}
          required
          onChange={(value) => setForm((current) => ({ ...current, bankName: value }))}
        />
        <TextField
          id="emp-branch"
          label="Bank branch"
          value={form.bankBranch}
          onChange={(value) => setForm((current) => ({ ...current, bankBranch: value }))}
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
          id="emp-basic"
          label="Basic salary"
          value={form.basic}
          required
          onChange={(value) => setForm((current) => ({ ...current, basic: value }))}
        />
        <TextField
          id="emp-hra"
          label="HRA"
          value={form.hra}
          onChange={(value) => setForm((current) => ({ ...current, hra: value }))}
        />
        <TextField
          id="emp-special"
          label="Special allowance"
          value={form.specialAllowance}
          onChange={(value) => setForm((current) => ({ ...current, specialAllowance: value }))}
        />
        <TextField
          id="emp-bonus"
          label="Statutory bonus"
          value={form.statutoryBonus}
          onChange={(value) => setForm((current) => ({ ...current, statutoryBonus: value }))}
        />
        <TextField
          id="emp-daily"
          label="Daily allowance"
          value={form.dailyAllowance}
          onChange={(value) => setForm((current) => ({ ...current, dailyAllowance: value }))}
        />
        <TextField
          id="emp-gratuity"
          label="Gratuity"
          value={form.gratuity}
          onChange={(value) => setForm((current) => ({ ...current, gratuity: value }))}
        />
        <TextField
          id="emp-leave"
          label="Leave encashment"
          value={form.leaveEncashment}
          onChange={(value) => setForm((current) => ({ ...current, leaveEncashment: value }))}
        />
        <p className="hr-hint is-wide">
          Amounts are monthly rupees. Blank means zero. Monthly gross is basic, HRA, special allowance, statutory bonus, and daily allowance.
          Gratuity and leave encashment are not added to that gross.
        </p>
      </div>
    ),
    access: (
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
          id="emp-status"
          label="Account"
          value={form.status}
          onChange={(value) =>
            setForm((current) => ({ ...current, status: value as Draft['status'] }))
          }
        >
          <option value="ACTIVE">Active</option>
          <option value="DISABLED">Inactive</option>
        </SelectField>
      </div>
    ),
  };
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
  grade,
  level,
  manager,
  roles,
  hasPhoto,
}: {
  form: Draft;
  department: string;
  location: string;
  team: string;
  grade: string;
  level: string;
  manager: string;
  roles: string;
  hasPhoto: boolean;
}) {
  const rows: Array<[string, string]> = [
    ['Name', fullName(form)],
    ['Email', form.email.trim()],
    ['Photo', hasPhoto ? 'Will upload with account' : 'Not set'],
    ['Phone', form.phone.trim() || 'Not set'],
    ['Join date', form.dateOfJoining || 'Not set'],
    ['Gender', form.gender || 'Not set'],
    ['Designation', form.designation.trim() || 'Not set'],
    ['Grade', grade === 'Unassigned' ? 'Not set' : grade],
    ['Level', level === 'Unassigned' ? 'Not set' : level],
    ['Employment type', form.employmentType || 'Not set'],
    ['Department', department],
    ['Location', location],
    ['Team', team],
    ['Manager', manager],
    ['Roles', roles || 'None'],
    ['Account', form.status === 'ACTIVE' ? 'Active' : 'Inactive'],
    ['PAN', form.panNumber.trim().toUpperCase() || 'Not set'],
    ['PF', form.pfIncluded ? form.pfNumber || 'Included' : 'Not included'],
    ['ESI', form.esiIncluded ? form.esiNumber || 'Included' : 'Not included'],
    ['Payment', form.paymentType || 'BANK_TRANSFER'],
    ['Bank', form.bankName.trim() || 'Not set'],
    ['Branch', form.bankBranch.trim() || 'Not set'],
    ['IFSC', form.ifscCode.trim().toUpperCase() || 'Not set'],
    ['Account number', form.bankAccountNumber.replace(/\s/g, '') || 'Not set'],
    ['Password', 'Will be set on this account'],
  ];
  return (
    <>
      <ul className="hr-review">
        {rows.map(([label, value]) => (
          <li key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </li>
        ))}
      </ul>
      <p className="hr-hint">The employee code is assigned when the account is created.</p>
    </>
  );
}
