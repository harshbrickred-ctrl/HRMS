import { apiFetch } from '../lib/api';

export type LeaveBalanceDto = {
  leaveTypeId?: string;
  code: string;
  type: string;
  /** False for leave with no day limit, such as loss of pay. */
  usesBalance?: boolean;
  isPaid?: boolean;
  entitled: number;
  used: number;
  pending: number;
  available: number;
};

/** A leave type and the rules the employee form checks before sending. */
export type LeaveTypeDto = {
  id: string;
  code: string;
  name: string;
  description: string;
  active: boolean;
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
};

export type LeaveCycleDto = { start: string; end: string; label: string; startMonth: number };

export type LeaveRequestDto = {
  id: string;
  employeeId: string;
  leaveTypeId?: string;
  code: string;
  type: string;
  typeCode: string;
  startDate: string;
  endDate: string;
  days: number;
  halfDayStart: boolean;
  halfDayEnd: boolean;
  fromHalfStart?: boolean;
  fromHalfEnd?: boolean;
  toHalfStart?: boolean;
  toHalfEnd?: boolean;
  reason: string;
  status: string;
  decisionNote: string;
  decidedAt: string | null;
  cancelledAt?: string | null;
  cancelReason?: string;
  submittedAt: string;
  person?: { id: string; name: string; photo: string; employeeCode: string } | null;
};

export type MyLeave = {
  balances: LeaveBalanceDto[];
  requests: LeaveRequestDto[];
  holidays: Array<{ date: string; name: string }>;
  types: LeaveTypeDto[];
  cycle: LeaveCycleDto;
};

export function fetchMyLeave() {
  return apiFetch<MyLeave>('/api/v1/leave/me');
}

export function leaveHalfLabel(request: {
  startDate: string;
  endDate: string;
  halfDayStart?: boolean;
  halfDayEnd?: boolean;
  fromHalfStart?: boolean;
  fromHalfEnd?: boolean;
  toHalfStart?: boolean;
  toHalfEnd?: boolean;
}) {
  const same = request.startDate.slice(0, 10) === request.endDate.slice(0, 10);
  const fromStart = Boolean(request.fromHalfStart);
  const fromEnd = Boolean(request.fromHalfEnd);
  const toStart = Boolean(request.toHalfStart);
  const toEnd = Boolean(request.toHalfEnd);
  if (!fromStart && !fromEnd && !toStart && !toEnd) {
    return request.halfDayStart || request.halfDayEnd ? 'Half day' : '';
  }
  if (same) {
    if (fromStart) return 'Half Day Start';
    if (fromEnd) return 'Half Day End';
    return 'Half day';
  }
  const parts: string[] = [];
  if (fromStart) parts.push('From Half Day Start');
  if (fromEnd) parts.push('From Half Day End');
  if (toStart) parts.push('To Half Day Start');
  if (toEnd) parts.push('To Half Day End');
  return parts.join(' · ');
}

export function applyLeaveRequest(input: {
  code: string;
  fromDate: string;
  toDate: string;
  halfDayStart?: boolean;
  halfDayEnd?: boolean;
  fromHalfStart?: boolean;
  fromHalfEnd?: boolean;
  toHalfStart?: boolean;
  toHalfEnd?: boolean;
  reason: string;
}) {
  return apiFetch<LeaveRequestDto>('/api/v1/leave/me/requests', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function withdrawLeaveRequest(id: string) {
  return apiFetch<MyLeave>(`/api/v1/leave/me/requests/${id}/withdraw`, { method: 'POST' });
}

export function fetchTeamLeave() {
  return apiFetch<{ requests: LeaveRequestDto[] }>('/api/v1/leave/team');
}

export function leaveDecisionToast(status: string) {
  if (status === 'Rejected') {
    return { message: 'Leave rejected.', tone: 'danger' as const };
  }
  return { message: 'Leave accepted.', tone: 'ok' as const };
}

export function decideLeaveRequest(id: string, status: 'Approved' | 'Rejected', note?: string) {
  return apiFetch<LeaveRequestDto>(`/api/v1/leave/team/requests/${id}/decision`, {
    method: 'POST',
    body: JSON.stringify({ status, note }),
  });
}
