import { apiFetch } from './api';

export type LeaveBalanceDto = {
  leaveTypeId?: string;
  code: string;
  type: string;
  usesBalance?: boolean;
  isPaid?: boolean;
  entitled: number;
  used: number;
  pending: number;
  available: number;
};

export type LeaveRequestDto = {
  id: string;
  employeeId: string;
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

/** A leave type and the rules the form checks before sending. */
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

export type MyLeave = {
  balances: LeaveBalanceDto[];
  requests: LeaveRequestDto[];
  holidays: Array<{ date: string; name: string }>;
  types: LeaveTypeDto[];
  cycle: { start: string; end: string; label: string; startMonth: number };
};

export function fetchMyLeave() {
  return apiFetch<MyLeave>('/leave/me');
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
  return apiFetch<LeaveRequestDto>('/leave/me/requests', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function withdrawLeaveRequest(id: string) {
  return apiFetch<MyLeave>(`/leave/me/requests/${id}/withdraw`, { method: 'POST' });
}

export function fetchTeamLeave() {
  return apiFetch<{ requests: LeaveRequestDto[] }>('/leave/team');
}

export function fetchCompanyLeave() {
  return apiFetch<{ requests: LeaveRequestDto[] }>('/leave/company');
}

export function applyLeaveForEmployee(input: {
  employeeId: string;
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
  return apiFetch<LeaveRequestDto>('/leave/company/requests', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function decideLeaveRequest(id: string, status: 'Approved' | 'Rejected', note?: string) {
  return apiFetch<LeaveRequestDto>(`/leave/team/requests/${id}/decision`, {
    method: 'POST',
    body: JSON.stringify({ status, note }),
  });
}

function addDays(iso: string, days: number) {
  const date = new Date(`${iso}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function isWeekend(iso: string) {
  const dow = new Date(`${iso}T12:00:00.000Z`).getUTCDay();
  return dow === 0 || dow === 6;
}

function hasWorkingDay(from: string, to: string, holidaySet: Set<string>) {
  if (to < from) return false;
  let cursor = from;
  while (cursor <= to) {
    if (!isWeekend(cursor) && !holidaySet.has(cursor)) return true;
    cursor = addDays(cursor, 1);
  }
  return false;
}

export function workingDaysBetween(
  start: string,
  end: string,
  holidayDates: string[],
  halfDayStart: boolean,
  halfDayEnd: boolean,
  sandwich = false,
) {
  const holidaySet = new Set(holidayDates);
  if (end < start) return 0;
  let days = 0;
  let cursor = start;
  while (cursor <= end) {
    if (!isWeekend(cursor) && !holidaySet.has(cursor)) days += 1;
    cursor = addDays(cursor, 1);
  }
  if (days === 0) return 0;
  if (sandwich) {
    cursor = addDays(start, 1);
    while (cursor < end) {
      if (
        isWeekend(cursor) &&
        hasWorkingDay(start, addDays(cursor, -1), holidaySet) &&
        hasWorkingDay(addDays(cursor, 1), end, holidaySet)
      ) {
        days += 1;
      }
      cursor = addDays(cursor, 1);
    }
  }
  return chargeHalfDays(days, start, end, halfDayStart, halfDayEnd);
}

function chargeHalfDays(
  days: number,
  start: string,
  end: string,
  halfDayStart: boolean,
  halfDayEnd: boolean,
) {
  if (start === end) return halfDayStart !== halfDayEnd ? 0.5 : days;
  const halves = Number(halfDayStart) + Number(halfDayEnd);
  return Math.max(0, days - halves * 0.5);
}
