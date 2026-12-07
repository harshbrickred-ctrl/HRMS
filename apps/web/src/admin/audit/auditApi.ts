import { apiFetch } from '../../lib/api';

export type AuditEvent = {
  id: string;
  at: string;
  action: string;
  entityType: string;
  entityId: string | null;
  actor: { id: string; email: string } | null;
  metadata: unknown;
};

export type AuditPage = { events: AuditEvent[]; nextCursor: string | null };

export type AuditFilters = {
  action?: string;
  entityType?: string;
  actor?: string;
  q?: string;
  from?: string;
  to?: string;
  limit?: string;
  cursor?: string;
};

export function fetchAudit(filters: AuditFilters = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value);
  }
  const suffix = query.size ? `?${query}` : '';
  return apiFetch<AuditPage>(`/api/v1/admin/audit${suffix}`);
}

export function fetchAuditFacets() {
  return apiFetch<{ actions: string[]; entityTypes: string[] }>('/api/v1/admin/audit/facets');
}
