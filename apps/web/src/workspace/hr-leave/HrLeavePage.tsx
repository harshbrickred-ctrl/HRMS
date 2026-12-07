import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchHrOrg, type HrOrg } from '../hrApi';
import { BalancesTab } from './BalancesTab';
import { fetchTypes, type LeaveTypeRow } from './hrLeaveApi';
import { ReportsTab } from './ReportsTab';
import { RequestsTab } from './RequestsTab';
import { Alert, messageOf, type HrLeaveContext } from './shared';

const TABS = [
  { id: 'requests', label: 'Requests' },
  { id: 'balances', label: 'Balances' },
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

/**
 * HR's leave desk: decide and file requests, check balances and post adjustments, and run
 * reports. Leave types, policies, holidays, accrual and year end are configured by Admin.
 */
export function HrLeavePage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const tab: TabId = TABS.some((item) => item.id === requested) ? (requested as TabId) : 'requests';
  const [org, setOrg] = useState<HrOrg>(EMPTY_ORG);
  const [types, setTypes] = useState<LeaveTypeRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchHrOrg(), fetchTypes()])
      .then(([orgData, typeRows]) => {
        if (cancelled) return;
        setOrg(orgData);
        setTypes(typeRows);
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

  const ctx: HrLeaveContext = { org, types, refreshOverview: () => undefined };

  return (
    <div className="la-page admin-page">
      <header className="admin-page-head">
        <div>
          <h1>Leave</h1>
          <p className="admin-page-sub">
            Decide leave requests, file leave for someone, check balances and run reports. Leave types, policies and
            holidays are set by Admin.
          </p>
        </div>
      </header>

      <nav className="la-tabs" role="tablist" aria-label="Leave sections">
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
          </button>
        ))}
      </nav>

      <Alert error={error} />
      {!ready ? <p className="la-empty">Loading leave…</p> : null}
      {ready && !error ? (
        <>
          {tab === 'requests' ? <RequestsTab ctx={ctx} /> : null}
          {tab === 'balances' ? <BalancesTab ctx={ctx} /> : null}
          {tab === 'reports' ? <ReportsTab ctx={ctx} /> : null}
        </>
      ) : null}
    </div>
  );
}
