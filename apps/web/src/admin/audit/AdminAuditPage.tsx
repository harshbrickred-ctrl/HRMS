import { Fragment, useEffect, useState } from 'react';
import { fetchAudit, fetchAuditFacets, type AuditEvent, type AuditFilters } from './auditApi';
import { Alert, Empty, Loading, Page, Panel, formatDateTime, messageOf, useLoad } from '../kit';

export function AdminAuditPage() {
  const facets = useLoad(fetchAuditFacets);
  const [filters, setFilters] = useState<AuditFilters>({});
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [applied, setApplied] = useState<AuditFilters | null>(null);

  async function load(next: AuditFilters, append: boolean) {
    setLoading(true);
    setError(null);
    try {
      const page = await fetchAudit({ ...next, limit: '50', ...(append && cursor ? { cursor } : {}) });
      setEvents((current) => (append ? [...current, ...page.events] : page.events));
      setCursor(page.nextCursor);
      setApplied(next);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load({}, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (patch: AuditFilters) => setFilters((current) => ({ ...current, ...patch }));

  return (
    <Page title="Audit log" subtitle="Every recorded change: who did what, to which record, and when.">
      <Panel>
        <form
          className="la-filters"
          onSubmit={(event) => {
            event.preventDefault();
            void load(filters, false);
          }}
        >
          <select className="la-input" aria-label="Action" value={filters.action ?? ''} onChange={(e) => set({ action: e.target.value })}>
            <option value="">All actions</option>
            {(facets.data?.actions ?? []).map((action) => (
              <option key={action}>{action}</option>
            ))}
          </select>
          <select className="la-input" aria-label="Record type" value={filters.entityType ?? ''} onChange={(e) => set({ entityType: e.target.value })}>
            <option value="">All record types</option>
            {(facets.data?.entityTypes ?? []).map((type) => (
              <option key={type}>{type}</option>
            ))}
          </select>
          <input className="la-input" placeholder="Actor email" aria-label="Actor email" value={filters.actor ?? ''} onChange={(e) => set({ actor: e.target.value })} />
          <input className="la-input" type="date" aria-label="From" value={filters.from ?? ''} onChange={(e) => set({ from: e.target.value })} />
          <input className="la-input" type="date" aria-label="To" value={filters.to ?? ''} onChange={(e) => set({ to: e.target.value })} />
          <button type="submit" className="ess-btn ess-btn-primary" disabled={loading}>
            Apply
          </button>
          <button
            type="button"
            className="ess-btn"
            onClick={() => {
              setFilters({});
              void load({}, false);
            }}
          >
            Clear
          </button>
        </form>
        <Alert error={error} />
        {loading && events.length === 0 ? <Loading what="audit events" /> : null}
        {!loading && events.length === 0 && !error ? <Empty>No events match.</Empty> : null}
        {events.length > 0 ? (
          <div className="la-table-wrap">
            <table className="la-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Record</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <Fragment key={event.id}>
                    <tr>
                      <td>{formatDateTime(event.at)}</td>
                      <td>{event.actor?.email ?? 'System'}</td>
                      <td>{event.action}</td>
                      <td>
                        {event.entityType}
                        {event.entityId ? <small>{event.entityId}</small> : null}
                      </td>
                      <td>
                        {event.metadata ? (
                          <button type="button" className="ess-btn" onClick={() => setOpenId(openId === event.id ? null : event.id)}>
                            {openId === event.id ? 'Hide' : 'Details'}
                          </button>
                        ) : null}
                      </td>
                    </tr>
                    {openId === event.id ? (
                      <tr key={`${event.id}-meta`}>
                        <td colSpan={5}>
                          <pre className="la-pre">{JSON.stringify(event.metadata, null, 2)}</pre>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {cursor ? (
          <div className="la-actions">
            <button type="button" className="ess-btn" disabled={loading} onClick={() => void load(applied ?? filters, true)}>
              {loading ? 'Loading…' : 'Load more'}
            </button>
          </div>
        ) : null}
      </Panel>
    </Page>
  );
}
