import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { EmployeePhoto } from '../../ess/components/EmployeePhoto';
import { showToast } from '../../ui/toast';
import {
  adjustBalance,
  fetchBalances,
  fetchEmployeeBalances,
  reprovisionEmployee,
  type BalancesOverview,
  type EmployeeBalances,
} from './leaveAdminApi';
import { Alert, Empty, Field, formatDate, formatDays, messageOf, type AdminContext } from './shared';

const KIND_LABELS: Record<string, string> = {
  OPENING: 'Opening',
  ACCRUAL: 'Accrual',
  CARRY_FORWARD: 'Carried forward',
  LAPSE: 'Lapsed',
  ADJUSTMENT: 'Adjustment',
  ENCASH: 'Encashed',
};

export function BalancesTab({ ctx }: { ctx: AdminContext }) {
  const [search, setSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [data, setData] = useState<BalancesOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await fetchBalances({ q: search.trim() || undefined, departmentId: departmentId || undefined }));
      setError(null);
    } catch (err) {
      setError(messageOf(err));
    }
  }, [search, departmentId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), search ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [load, search]);

  const columns = data?.types.filter((type) => type.usesBalance) ?? [];

  return (
    <div className="la-stack">
      <section className="la-panel">
        <div className="la-panel-head">
          <div>
            <h2>Balances{data ? ` · ${data.cycle.label}` : ''}</h2>
            <p>
              Entitled days come from policy and accrual. Used and pending come from real leave requests, so
              nothing here is typed in by hand. Open a person to see the ledger or add a recorded adjustment.
            </p>
          </div>
        </div>
        <div className="la-filters">
          <input
            type="search"
            className="la-input"
            placeholder="Search name or code"
            aria-label="Search people"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <select className="la-input" aria-label="Department" value={departmentId} onChange={(event) => setDepartmentId(event.target.value)}>
            <option value="">All departments</option>
            {ctx.org.departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </select>
        </div>
        <Alert error={error} />
        {!data ? <Empty>Loading balances…</Empty> : null}
        {data && data.rows.length === 0 ? <Empty>No people match.</Empty> : null}
        {data && data.rows.length > 0 ? (
          <div className="la-table-wrap">
            <table className="la-table is-compact">
              <thead>
                <tr>
                  <th>Person</th>
                  {columns.map((type) => (
                    <th key={type.id} className="num" title={type.name}>
                      {type.code}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr
                    key={row.employee.id}
                    className={selected === row.employee.id ? 'is-selected' : 'is-clickable'}
                    onClick={() => setSelected(row.employee.id)}
                  >
                    <td>
                      <div className="la-person">
                        <EmployeePhoto src={row.employee.photo} name={row.employee.name} size="sm" />
                        <span>
                          <strong>{row.employee.name}</strong>
                          <small>
                            {row.employee.employeeCode}
                            {row.employee.department ? ` · ${row.employee.department}` : ''}
                          </small>
                        </span>
                      </div>
                    </td>
                    {columns.map((type) => {
                      const figure = row.balances[type.id];
                      return (
                        <td
                          key={type.id}
                          className={figure && figure.available < 0 ? 'num is-over' : 'num'}
                          title={
                            figure
                              ? `Entitled ${formatDays(figure.entitled)}, used ${formatDays(figure.used)}, pending ${formatDays(figure.pending)}`
                              : undefined
                          }
                        >
                          {figure ? formatDays(figure.available) : '-'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {columns.length > 0 ? <p className="la-note">Each cell shows days still available. Hover to see entitled, used and pending.</p> : null}
      </section>

      {selected ? (
        <EmployeePanel
          key={selected}
          employeeId={selected}
          onClose={() => setSelected(null)}
          onChanged={() => void load()}
        />
      ) : null}
    </div>
  );
}

function EmployeePanel({
  employeeId,
  onClose,
  onChanged,
}: {
  employeeId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [detail, setDetail] = useState<EmployeeBalances | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [typeId, setTypeId] = useState('');
  const [days, setDays] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const next = await fetchEmployeeBalances(employeeId);
      setDetail(next);
      setTypeId((current) => current || next.balances.find((row) => row.usesBalance)?.leaveTypeId || '');
      setError(null);
    } catch (err) {
      setError(messageOf(err));
    }
  }, [employeeId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onAdjust(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await adjustBalance(employeeId, { leaveTypeId: typeId, days: Number(days), reason: reason.trim() });
      showToast('Adjustment recorded in the ledger.');
      setDays('');
      setReason('');
      await load();
      onChanged();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function onReprovision() {
    setBusy(true);
    setError(null);
    try {
      setDetail(await reprovisionEmployee(employeeId));
      showToast('Policy applied. Missing credits were added.');
      onChanged();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  if (!detail) {
    return (
      <section className="la-panel">
        <Alert error={error} />
        {!error ? <Empty>Loading…</Empty> : null}
      </section>
    );
  }

  const balanceTypes = detail.balances.filter((row) => row.usesBalance);
  const otherTypes = detail.balances.filter((row) => !row.usesBalance);

  return (
    <section className="la-panel">
      <div className="la-panel-head">
        <div className="la-person is-large">
          <EmployeePhoto src={detail.employee.photo} name={detail.employee.name} size="md" />
          <span>
            <h2>{detail.employee.name}</h2>
            <small>
              {detail.employee.employeeCode}
              {detail.employee.designation ? ` · ${detail.employee.designation}` : ''}
              {detail.employee.department ? ` · ${detail.employee.department}` : ''}
            </small>
            <small>Leave year {detail.cycle.label}</small>
          </span>
        </div>
        <div className="la-actions">
          <button type="button" className="ess-btn ess-btn-ghost" disabled={busy} onClick={() => void onReprovision()}>
            Apply policy again
          </button>
          <button type="button" className="ess-btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
      <Alert error={error} />

      <div className="la-cards">
        {balanceTypes.map((row) => (
          <article key={row.leaveTypeId} className={row.available < 0 ? 'la-card is-over' : 'la-card'}>
            <header>
              <h3>{row.type}</h3>
              <span>{row.code}</span>
            </header>
            <p className="la-big">
              {formatDays(row.available)} <small>available</small>
            </p>
            <dl>
              <div>
                <dt>Entitled</dt>
                <dd>{formatDays(row.entitled)}</dd>
              </div>
              <div>
                <dt>Used</dt>
                <dd>{formatDays(row.used)}</dd>
              </div>
              <div>
                <dt>Pending</dt>
                <dd>{formatDays(row.pending)}</dd>
              </div>
            </dl>
          </article>
        ))}
      </div>
      {otherTypes.length > 0 ? (
        <p className="la-note">
          No balance is kept for {otherTypes.map((row) => row.type).join(', ')}. These are tracked by requests only.
        </p>
      ) : null}

      <form className="la-form" onSubmit={(event) => void onAdjust(event)}>
        <h3>Record an adjustment</h3>
        <p className="la-note">
          Use a positive number to add days and a negative number to remove them. Every adjustment is kept in the
          ledger with your reason.
        </p>
        <div className="la-grid">
          <Field label="Leave type">
            <select value={typeId} onChange={(event) => setTypeId(event.target.value)} required>
              {balanceTypes.map((row) => (
                <option key={row.leaveTypeId} value={row.leaveTypeId}>
                  {row.type}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Days" hint="In steps of 0.5, for example 2 or -1.5">
            <input type="number" step="0.5" value={days} onChange={(event) => setDays(event.target.value)} required />
          </Field>
          <Field label="Reason" wide>
            <input value={reason} onChange={(event) => setReason(event.target.value)} minLength={3} maxLength={300} required />
          </Field>
        </div>
        <div className="la-actions">
          <button
            type="submit"
            className="ess-btn ess-btn-primary"
            disabled={busy || !typeId || !Number(days) || reason.trim().length < 3}
          >
            {busy ? 'Saving…' : 'Record adjustment'}
          </button>
        </div>
      </form>

      <h3>Ledger for {detail.cycle.label}</h3>
      {detail.entries.length === 0 ? (
        <Empty>No entries yet. Run accrual from the Year end tab to credit this year.</Empty>
      ) : (
        <div className="la-table-wrap">
          <table className="la-table is-compact">
            <thead>
              <tr>
                <th>Date</th>
                <th>Leave type</th>
                <th>Entry</th>
                <th className="num">Days</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {detail.entries.map((entry) => (
                <tr key={entry.id}>
                  <td>{formatDate(entry.createdAt)}</td>
                  <td>{entry.type}</td>
                  <td>{KIND_LABELS[entry.kind] ?? entry.kind}</td>
                  <td className={entry.days < 0 ? 'num is-over' : 'num'}>
                    {entry.days > 0 ? '+' : ''}
                    {formatDays(entry.days)}
                  </td>
                  <td>{entry.reason || entry.periodKey || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
