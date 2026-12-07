import { apiBlob, apiFetch } from '../lib/api';

export type HrNamed = { id: string; name: string };

export type HrTeam = {
  id: string;
  name: string;
  departmentId: string;
  departmentName: string;
  managerId: string | null;
  managerName: string | null;
};

export type HrOrg = {
  departments: HrNamed[];
  locations: HrNamed[];
  teams: HrTeam[];
  grades: HrNamed[];
  levels: HrNamed[];
  designations: HrNamed[];
  employmentTypes: HrNamed[];
};

export type HrRole = { id: string; code: string; name: string };

export type HrLeaveBalance = {
  id: string;
  code: string;
  type: string;
  entitled: number;
  used: number;
  pending: number;
  available: number;
};

export type HrDocument = {
  id: string;
  fileName: string;
  category: string;
  uploadedAt: string;
};

export type HrEmployee = {
  id: string;
  userId: string;
  email: string;
  status: 'ACTIVE' | 'DISABLED';
  roles: string[];
  employeeCode: string;
  firstName: string;
  lastName: string;
  designation: string;
  photo: string;
  departmentId: string | null;
  departmentName: string | null;
  locationId: string | null;
  locationName: string | null;
  teamId: string | null;
  teamName: string | null;
  managerId: string | null;
  managerName: string | null;
  gradeId: string | null;
  gradeName: string | null;
  levelId: string | null;
  levelName: string | null;
  designationId: string | null;
  designationName: string | null;
  employmentTypeId: string | null;
  employmentTypeName: string | null;
  createdAt?: string;
  dateOfBirth: string | null;
  gender: string;
  phone: string;
  dateOfJoining: string | null;
  probationDays: number | null;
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
  salary: {
    basic: number;
    hra: number;
    special: number;
    statutoryBonus: number;
    dailyAllowance: number;
    gratuity: number;
    leaveEncashment: number;
  } | null;
  leaveBalances?: HrLeaveBalance[];
  documents?: HrDocument[];
};

export type DirectoryPerson = {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  designation: string;
  photo: string;
  email: string;
  status: 'ACTIVE' | 'DISABLED';
  departmentId: string | null;
  departmentName: string | null;
  locationId: string | null;
  locationName: string | null;
  teamId: string | null;
  teamName: string | null;
  managerId: string | null;
  managerName: string | null;
  gradeId?: string | null;
  gradeName?: string | null;
  levelId?: string | null;
  levelName?: string | null;
  designationId?: string | null;
  employmentTypeId?: string | null;
  employmentType?: string;
};

export function fetchHrOrg() {
  return apiFetch<HrOrg>('/api/v1/hr/org');
}

function jobMasterApi(kind: 'grades' | 'levels' | 'designations' | 'employment-types') {
  return `/api/v1/hr/${kind}`;
}

export function createJobMaster(
  kind: 'grades' | 'levels' | 'designations' | 'employment-types',
  name: string,
) {
  return apiFetch<HrNamed>(jobMasterApi(kind), {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export function renameJobMaster(
  kind: 'grades' | 'levels' | 'designations' | 'employment-types',
  id: string,
  name: string,
) {
  return apiFetch<HrNamed>(`${jobMasterApi(kind)}/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
}

export function deleteJobMaster(
  kind: 'grades' | 'levels' | 'designations' | 'employment-types',
  id: string,
) {
  return apiFetch<{ ok: boolean }>(`${jobMasterApi(kind)}/${id}`, { method: 'DELETE' });
}

export function createDepartment(name: string) {
  return apiFetch<HrNamed>('/api/v1/hr/departments', {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export function renameDepartment(id: string, name: string) {
  return apiFetch<HrNamed>(`/api/v1/hr/departments/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
}

export function deleteDepartment(id: string) {
  return apiFetch<{ ok: boolean }>(`/api/v1/hr/departments/${id}`, { method: 'DELETE' });
}

export function createLocation(name: string) {
  return apiFetch<HrNamed>('/api/v1/hr/locations', {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export function renameLocation(id: string, name: string) {
  return apiFetch<HrNamed>(`/api/v1/hr/locations/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
}

export function deleteLocation(id: string) {
  return apiFetch<{ ok: boolean }>(`/api/v1/hr/locations/${id}`, { method: 'DELETE' });
}

export function createTeam(input: { name: string; departmentId: string; managerId?: string }) {
  return apiFetch<HrTeam>('/api/v1/hr/teams', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateTeam(
  id: string,
  input: { name?: string; departmentId?: string; managerId?: string | null },
) {
  return apiFetch<HrTeam>(`/api/v1/hr/teams/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deleteTeam(id: string) {
  return apiFetch<{ ok: boolean }>(`/api/v1/hr/teams/${id}`, { method: 'DELETE' });
}

export function fetchHrRoles() {
  return apiFetch<HrRole[]>('/api/v1/hr/roles');
}

export function fetchHrEmployees() {
  return apiFetch<HrEmployee[]>('/api/v1/hr/employees');
}

export function fetchHrEmployee(id: string) {
  return apiFetch<HrEmployee>(`/api/v1/hr/employees/${id}`);
}

export type HrEmployeeWrite = {
  firstName?: string;
  lastName?: string;
  email?: string;
  password?: string;
  designation?: string;
  roleCodes?: string[];
  departmentId?: string | null;
  locationId?: string | null;
  teamId?: string | null;
  managerId?: string | null;
  gradeId?: string | null;
  levelId?: string | null;
  designationId?: string | null;
  employmentTypeId?: string | null;
  status?: 'ACTIVE' | 'DISABLED';
  dateOfBirth?: string | null;
  gender?: string;
  phone?: string;
  dateOfJoining?: string | null;
  probationDays?: number | null;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  fatherName?: string;
  spouseName?: string;
  aadhaarNumber?: string;
  employmentType?: string;
  panNumber?: string;
  pfIncluded?: boolean;
  pfNumber?: string;
  uanNumber?: string;
  pfExcessMode?: string;
  esiIncluded?: boolean;
  esiNumber?: string;
  lwfIncluded?: boolean;
  paymentType?: string;
  bankName?: string;
  bankBranch?: string;
  ifscCode?: string;
  bankAccountNumber?: string;
  basic?: number;
  hra?: number;
  specialAllowance?: number;
  statutoryBonus?: number;
  dailyAllowance?: number;
  gratuity?: number;
  leaveEncashment?: number;
};

export type HrEmployeeCreateInput = HrEmployeeWrite & {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  designation: string;
  roleCodes: string[];
};

export type HrBulkCreateResult = {
  created: HrEmployee[];
  errors: Array<{ index: number; email: string; message: string }>;
  createdCount: number;
  errorCount: number;
};

export function createHrEmployee(input: HrEmployeeCreateInput) {
  return apiFetch<HrEmployee>('/api/v1/hr/employees', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function createHrEmployeesBulk(employees: HrEmployeeCreateInput[]) {
  return apiFetch<HrBulkCreateResult>('/api/v1/hr/employees/bulk', {
    method: 'POST',
    body: JSON.stringify({ employees }),
  });
}

export function updateHrEmployee(id: string, input: HrEmployeeWrite) {
  return apiFetch<HrEmployee>(`/api/v1/hr/employees/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function uploadHrPhoto(employeeId: string, file: File) {
  const body = new FormData();
  body.set('file', file);
  return apiFetch<HrEmployee>(`/api/v1/hr/employees/${employeeId}/photo`, {
    method: 'POST',
    body,
  });
}

export function clearHrPhoto(employeeId: string) {
  return apiFetch<HrEmployee>(`/api/v1/hr/employees/${employeeId}/photo`, {
    method: 'DELETE',
  });
}

export function uploadHrDocument(employeeId: string, file: File, category: string) {
  const body = new FormData();
  body.set('file', file);
  body.set('category', category);
  return apiFetch<HrEmployee>(`/api/v1/hr/employees/${employeeId}/documents`, {
    method: 'POST',
    body,
  });
}

export function deleteHrDocument(employeeId: string, documentId: string) {
  return apiFetch<HrEmployee>(`/api/v1/hr/employees/${employeeId}/documents/${documentId}`, {
    method: 'DELETE',
  });
}

export async function downloadHrDocument(employeeId: string, documentId: string, fileName: string) {
  const blob = await apiBlob(`/api/v1/hr/employees/${employeeId}/documents/${documentId}`);
  saveBlob(blob, fileName);
}

export async function viewHrDocument(employeeId: string, documentId: string, fileName: string) {
  const blob = await apiBlob(`/api/v1/hr/employees/${employeeId}/documents/${documentId}`);
  openBlob(blob, fileName);
}

export function fetchMyEmployee() {
  return apiFetch<HrEmployee>('/api/v1/hr/me');
}

export function fetchDirectory() {
  return apiFetch<DirectoryPerson[]>('/api/v1/hr/me/directory');
}

export async function downloadMyDocument(documentId: string, fileName: string) {
  const blob = await apiBlob(`/api/v1/hr/me/documents/${documentId}`);
  saveBlob(blob, fileName);
}

export async function viewMyDocument(documentId: string, fileName: string) {
  const blob = await apiBlob(`/api/v1/hr/me/documents/${documentId}`);
  openBlob(blob, fileName);
}

function mimeFor(fileName: string) {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'doc') return 'application/msword';
  if (ext === 'docx') {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (ext === 'txt') return 'text/plain;charset=utf-8';
  return 'application/octet-stream';
}

function typedBlob(blob: Blob, fileName: string) {
  const type = mimeFor(fileName);
  return blob.type && blob.type !== 'application/octet-stream' ? blob : new Blob([blob], { type });
}

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(typedBlob(blob, fileName));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function openBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(typedBlob(blob, fileName));
  const opened = window.open(url, '_blank', 'noopener,noreferrer');
  if (!opened) {
    saveBlob(blob, fileName);
    URL.revokeObjectURL(url);
    return;
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
