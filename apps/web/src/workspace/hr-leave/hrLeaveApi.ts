import { apiBlob, apiFetch } from '../../lib/api';
import type { LeaveRequestDto } from '../leaveApi';

const BASE = '/api/v1/leave/hr';

export type LeaveCycle = { start: string; end: string; label: string; startMonth: number };

export type LeaveTypeRow = {
  id: string;
  code: string;
  name: string;
  description: string;
  active: boolean;
  sortOrder: number;
  isPaid: boolean;
  usesBalance: boolean;
  allowHalfDay: boolean;
  /** null = unlimited, 0 = no back-dating. */
  pastDays: number | null;
  /** null = unlimited, 0 = no future dates. */
  futureDays: number | null;
  sandwichRule: boolean;
  minNoticeDays: number;
  maxConsecutiveDays: number | null;
  requiresReason: boolean;
  requestCount: number;
};

export type LeaveTypeInput = Partial<Omit<LeaveTypeRow, 'id' | 'requestCount' | 'sortOrder'>> & {
  sortOrder?: number;
};

export type AccrualMode = 'UPFRONT' | 'MONTHLY' | 'QUARTERLY';

export type PolicyRule = {
  id?: string;
  leaveTypeId: string;
  code?: string;
  type?: string;
  annualDays: number;
  accrual: AccrualMode;
  prorateJoiners: boolean;
  carryForwardCap: number | null;
  maxBalance: number | null;
};

export type LeavePolicyRow = {
  id: string;
  name: string;
  description: string;
  active: boolean;
  isDefault: boolean;
  gradeId: string | null;
  levelId: string | null;
  employmentTypeId: string | null;
  locationId: string | null;
  departmentId: string | null;
  employees: number;
  rules: PolicyRule[];
};

export type PolicyInput = {
  name?: string;
  description?: string;
  active?: boolean;
  isDefault?: boolean;
  gradeId?: string | null;
  levelId?: string | null;
  employmentTypeId?: string | null;
  locationId?: string | null;
  departmentId?: string | null;
};

export type LeaveSettings = {
  leaveYearStartMonth: number;
  cycle: LeaveCycle;
  lastAccrualAt: string | null;
};

export type AdminOverview = {
  pending: number;
  onLeaveToday: number;
  cycle: LeaveCycle;
  lastAccrualAt: string | null;
};

export type AdminRequest = LeaveRequestDto & {
  department: string;
  canCancel: boolean;
  cancelledAt?: string | null;
  cancelReason?: string;
};

export type Figures = { entitled: number; used: number; pending: number; available: number };

export type BalancesOverview = {
  cycle: LeaveCycle;
  types: Array<{ id: string; code: string; name: string; usesBalance: boolean }>;
  rows: Array<{
    employee: { id: string; employeeCode: string; name: string; photo: string; department: string };
    balances: Record<string, Figures>;
  }>;
};

export type EmployeeBalances = {
  employee: {
    id: string;
    employeeCode: string;
    name: string;
    photo: string;
    department: string;
    designation: string;
  };
  cycle: LeaveCycle;
  balances: Array<
    {
      leaveTypeId: string;
      code: string;
      type: string;
      usesBalance: boolean;
      isPaid: boolean;
    } & Figures
  >;
  entries: Array<{
    id: string;
    leaveTypeId: string;
    code: string;
    type: string;
    kind: string;
    days: number;
    periodKey: string | null;
    reason: string;
    cycleStart: string;
    createdAt: string;
  }>;
};

export type AdminHoliday = { id: string; date: string; name: string; locationId: string | null; locationName: string | null };

export type YearEndPreview = {
  closing: { start: string; end: string; label: string };
  next: { start: string; end: string; label: string };
  rows: Array<{
    employeeId: string;
    employeeCode: string;
    name: string;
    leaveTypeId: string;
    code: string;
    type: string;
    entitled: number;
    used: number;
    pending: number;
    closing: number;
    carried: number;
    lapsed: number;
    closed: boolean;
  }>;
  totals: { carried: number; lapsed: number; open: number };
};

export type ReportKind = 'register' | 'balances' | 'utilisation' | 'lop' | 'ledger';

export type ReportResult = {
  kind: ReportKind;
  title: string;
  columns: Array<{ key: string; label: string }>;
  rows: Array<Record<string, string | number | null>>;
  summary: Array<{ label: string; value: string | number }>;
  fileName: string;
};

export type ReportFilters = Record<string, string | undefined>;

function query(params: Record<string, string | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

function send<T>(path: string, method: string, body?: unknown) {
  return apiFetch<T>(`${BASE}${path}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

// Leave types
export const fetchTypes = () => apiFetch<LeaveTypeRow[]>(`${BASE}/types`);
// Requests
export const fetchRequests = (filters: {
  status?: string;
  q?: string;
  leaveTypeId?: string;
  departmentId?: string;
  from?: string;
  to?: string;
}) => apiFetch<{ requests: AdminRequest[] }>(`${BASE}/requests${query(filters)}`);

export const applyForEmployee = (input: {
  employeeId: string;
  code: string;
  fromDate: string;
  toDate: string;
  fromHalfStart?: boolean;
  fromHalfEnd?: boolean;
  toHalfStart?: boolean;
  toHalfEnd?: boolean;
  reason: string;
}) => send<LeaveRequestDto>('/requests', 'POST', input);

export const decideRequest = (id: string, status: 'Approved' | 'Rejected', note?: string) =>
  send<LeaveRequestDto>(`/requests/${id}/decision`, 'POST', { status, note });

export const cancelRequest = (id: string, reason: string) =>
  send<LeaveRequestDto>(`/requests/${id}/cancel`, 'POST', { reason });

// Balances and ledger
export const fetchBalances = (filters: { q?: string; departmentId?: string }) =>
  apiFetch<BalancesOverview>(`${BASE}/balances${query(filters)}`);
export const fetchEmployeeBalances = (employeeId: string) =>
  apiFetch<EmployeeBalances>(`${BASE}/balances/${employeeId}`);
export const adjustBalance = (
  employeeId: string,
  input: { leaveTypeId: string; days: number; reason: string },
) => send<unknown>(`/balances/${employeeId}/adjustments`, 'POST', input);

// Reports
export const fetchReport = (kind: ReportKind, filters: ReportFilters) =>
  apiFetch<ReportResult>(`${BASE}/reports/${kind}${query(filters)}`);

export async function downloadReport(kind: ReportKind, filters: ReportFilters, fileName: string) {
  const blob = await apiBlob(`${BASE}/reports/${kind}${query({ ...filters, format: 'csv' })}`);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
