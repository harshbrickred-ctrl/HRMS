// The admin app talks to /admin/* and /leave/admin/* only. It never calls the HR, manager or
// company endpoints, because the admin role does not hold those permissions.
import { apiFetch } from './api';
import type { HrEmployee } from './hrApi';
import type { LeaveRequestDto } from './leaveApi';

export function fetchAdminEmployees() {
  return apiFetch<HrEmployee[]>('/admin/hr/employees');
}

export function fetchAdminLeave(status?: string) {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiFetch<{ requests: LeaveRequestDto[] }>(`/leave/admin/requests${query}`);
}

export function decideAdminLeave(id: string, status: 'Approved' | 'Rejected', note?: string) {
  return apiFetch<LeaveRequestDto>(`/leave/admin/requests/${id}/decision`, {
    method: 'POST',
    body: JSON.stringify({ status, note }),
  });
}
