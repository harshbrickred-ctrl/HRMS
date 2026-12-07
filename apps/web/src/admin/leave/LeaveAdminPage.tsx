import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchHrOrg, type HrOrg } from '../api/workforceApi';
import { BalancesTab } from './BalancesTab';
import { HolidaysTab } from './HolidaysTab';
import { PoliciesTab } from './PoliciesTab';
import { ReportsTab } from './ReportsTab';
import { RequestsTab } from './RequestsTab';
import { TypesTab } from './TypesTab';
import { YearEndTab } from './YearEndTab';
import { fetchOverview, fetchTypes, type AdminOverview, type LeaveTypeRow } from './leaveAdminApi';
import { Alert, formatDateTime, messageOf, type AdminContext } from './shared';

const TABS = [
  { id: 'requests', label: 'Requests' },
  { id: 'balances', label: 'Balances' },
  { id: 'types', label: 'Leave types' },
  { id: 'policies', label: 'Policies' },
  { id: 'holidays', label: 'Holidays' },
  { id: 'year-end', label: 'Year end' },
  { id: 'reports', label: 'Reports' },
] as const;

type TabId = (typeof TABS)[number]['id'];

const EMPTY_ORG: HrOrg = {
  departments: [],
  locations: [],
  teams: [],
  grades: [],
  levels: [],
  designations: [],
  employmentTypes: [],
};

export function LeaveAdminPage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const tab: TabId = TABS.some((item) => item.id === requested) ? (requested as TabId) : 'requests';
  const [org, setOrg] = useState<HrOrg>(EMPTY_ORG);
  const [types, setTypes] = useState<LeaveTypeRow[]>([]);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const refreshOverview = useCallback(() => {
    void fetchOverview()
      .then(setOverview)
      .catch(() => undefined);
  }, []);

  const reloadTypes = useCallback(async () => {
    setTypes(await fetchTypes());
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchHrOrg(), fetchTypes(), fetchOverview()])
      .then(([orgData, typeRows, overviewData]) => {
        if (cancelled) return;
        setOrg(orgData);
        setTypes(typeRows);
        setOverview(overviewData);
        setReady(true);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(messageOf(err));
        setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const ctx: AdminContext = { org, types, reloadTypes, refreshOverview };

  return (
    <div className="la-page admin-page">
      <header className="admin-page-head">
        <div>
          <h1>Leave Admin</h1>
          <p className="admin-page-sub">
            Leave types, policies, balances, holidays and reports, in one place. Balances follow policy and real
            leave requests, so there is nothing to keep in step by hand.
          </p>
        </div>
      </header>

      {overview ? (
        <dl className="la-stats la-overview">
          <div>
            <dt>Waiting for approval</dt>
            <dd>{overview.pending}</dd>
          </div>
          <div>
            <dt>On leave today</dt>
            <dd>{overview.onLeaveToday}</dd>
          </div>
          <div>
            <dt>Leave year</dt>
            <dd>{overview.cycle.label}</dd>
          </div>
          <div>
            <dt>Last accrual</dt>
            <dd>{overview.lastAccrualAt ? formatDateTime(overview.lastAccrualAt) : 'Not yet'}</dd>
          </div>
        </dl>
      ) : null}

      <nav className="la-tabs" role="tablist" aria-label="Leave admin sections">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={tab === item.id ? 'is-on' : undefined}
            onClick={() => setParams(item.id === 'requests' ? {} : { tab: item.id }, { replace: true })}
          >
            {item.label}
            {item.id === 'requests' && overview && overview.pending > 0 ? <span className="la-badge">{overview.pending}</span> : null}
          </button>
        ))}
      </nav>

      <Alert error={error} />
      {!ready ? <p className="la-empty">Loading leave admin…</p> : null}
      {ready && !error ? (
        <>
          {tab === 'requests' ? <RequestsTab ctx={ctx} /> : null}
          {tab === 'balances' ? <BalancesTab ctx={ctx} /> : null}
          {tab === 'types' ? <TypesTab ctx={ctx} /> : null}
          {tab === 'policies' ? <PoliciesTab ctx={ctx} /> : null}
          {tab === 'holidays' ? <HolidaysTab ctx={ctx} /> : null}
          {tab === 'year-end' ? <YearEndTab ctx={ctx} /> : null}
          {tab === 'reports' ? <ReportsTab ctx={ctx} /> : null}
        </>
      ) : null}
    </div>
  );
}
