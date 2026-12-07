import { useState, type FormEvent } from 'react';
import { showToast } from '../../ui/toast';
import {
  downloadReport,
  fetchReport,
  type ReportFilters,
  type ReportKind,
  type ReportResult,
} from './hrLeaveApi';
import { Alert, Empty, Field, messageOf, type HrLeaveContext } from './shared';

const REPORTS: Array<{ kind: ReportKind; label: string; detail: string }> = [
  { kind: 'lop', label: 'Loss of pay for payroll', detail: 'LOP days per person for a month. Matches what salary uses.' },
  { kind: 'register', label: 'Leave register', detail: 'Every request with dates, status and decision.' },
  { kind: 'balances', label: 'Balances', detail: 'Entitled, used, pending and available per person and type.' },
  { kind: 'utilisation', label: 'Utilisation', detail: 'Approved days by department and leave type.' },
  { kind: 'ledger', label: 'Ledger', detail: 'Every credit, carry forward, lapse and adjustment.' },
];

const PREVIEW_ROWS = 200;

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function ReportsTab({ ctx }: { ctx: HrLeaveContext }) {
  const [kind, setKind] = useState<ReportKind>('lop');
  const [month, setMonth] = useState(currentMonth());
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [typeId, setTypeId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [cycleStart, setCycleStart] = useState('');
  const [ledgerKind, setLedgerKind] = useState('');
  const [includeAll, setIncludeAll] = useState(false);
  const [result, setResult] = useState<ReportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function filters(): ReportFilters {
    switch (kind) {
      case 'lop':
        return { month, all: includeAll ? 'true' : undefined };
      case 'register':
        return { from, to, status, leaveTypeId: typeId, departmentId };
      case 'balances':
        return { cycleStart, leaveTypeId: typeId, departmentId };
      case 'utilisation':
        return { from, to, leaveTypeId: typeId, departmentId };
      case 'ledger':
        return { from, to, leaveTypeId: typeId, departmentId, kind: ledgerKind };
    }
  }

  async function onRun(event?: FormEvent) {
    event?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setResult(await fetchReport(kind, filters()));
    } catch (err) {
      setResult(null);
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function onDownload() {
    setBusy(true);
    setError(null);
    try {
      await downloadReport(kind, filters(), result?.fileName ?? `leave-${kind}.csv`);
      showToast('Report downloaded.');
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  function choose(next: ReportKind) {
    setKind(next);
    setResult(null);
    setError(null);
  }

  const usesRange = kind === 'register' || kind === 'utilisation' || kind === 'ledger';
  const usesType = kind !== 'lop';

  return (
    <div className="la-split">
      <aside className="la-panel la-rail">
        <h2>Reports</h2>
        <ul className="la-list">
          {REPORTS.map((report) => (
            <li key={report.kind}>
              <button type="button" className={kind === report.kind ? 'is-selected' : undefined} onClick={() => choose(report.kind)}>
                <strong>{report.label}</strong>
                <small>{report.detail}</small>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <div className="la-stack">
        <form className="la-panel la-form" onSubmit={(event) => void onRun(event)}>
          <h2>{REPORTS.find((report) => report.kind === kind)?.label}</h2>
          <div className="la-grid">
            {kind === 'lop' ? (
              <>
                <Field label="Month">
                  <input type="month" value={month} onChange={(event) => setMonth(event.target.value)} required />
                </Field>
                <label className="la-check">
                  <input type="checkbox" checked={includeAll} onChange={(event) => setIncludeAll(event.target.checked)} />
                  <span>Include people with no loss of pay</span>
                </label>
              </>
            ) : null}
            {usesRange ? (
              <>
                <Field label="From">
                  <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
                </Field>
                <Field label="To">
                  <input type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} />
                </Field>
              </>
            ) : null}
            {kind === 'balances' ? (
              <Field label="Leave year starting" hint="Leave empty for the current leave year.">
                <input type="date" value={cycleStart} onChange={(event) => setCycleStart(event.target.value)} />
              </Field>
            ) : null}
            {kind === 'register' ? (
              <Field label="Status">
                <select value={status} onChange={(event) => setStatus(event.target.value)}>
                  <option value="">Any</option>
                  {['Pending', 'Approved', 'Rejected', 'Withdrawn', 'Cancelled'].map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            {kind === 'ledger' ? (
              <Field label="Entry">
                <select value={ledgerKind} onChange={(event) => setLedgerKind(event.target.value)}>
                  <option value="">Any</option>
                  {['OPENING', 'ACCRUAL', 'CARRY_FORWARD', 'LAPSE', 'ADJUSTMENT', 'ENCASH'].map((item) => (
                    <option key={item} value={item}>
                      {item.replace('_', ' ').toLowerCase()}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            {usesType ? (
              <Field label="Leave type">
                <select value={typeId} onChange={(event) => setTypeId(event.target.value)}>
                  <option value="">All</option>
                  {ctx.types.map((type) => (
                    <option key={type.id} value={type.id}>
                      {type.name}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            {usesType ? (
              <Field label="Department">
                <select value={departmentId} onChange={(event) => setDepartmentId(event.target.value)}>
                  <option value="">All</option>
                  {ctx.org.departments.map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.name}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
          </div>
          <div className="la-actions">
            <button type="submit" className="ess-btn ess-btn-primary" disabled={busy}>
              {busy ? 'Working…' : 'Show report'}
            </button>
            <button type="button" className="ess-btn" disabled={busy} onClick={() => void onDownload()}>
              Download CSV
            </button>
          </div>
        </form>

        <Alert error={error} />

        {result ? (
          <section className="la-panel">
            <div className="la-panel-head">
              <h2>{result.title}</h2>
            </div>
            <dl className="la-stats">
              {result.summary.map((item) => (
                <div key={item.label}>
                  <dt>{item.label}</dt>
                  <dd>{item.value}</dd>
                </div>
              ))}
            </dl>
            {result.rows.length === 0 ? <Empty>Nothing to report for these filters.</Empty> : null}
            {result.rows.length > 0 ? (
              <div className="la-table-wrap">
                <table className="la-table is-compact">
                  <thead>
                    <tr>
                      {result.columns.map((column) => (
                        <th key={column.key}>{column.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.slice(0, PREVIEW_ROWS).map((row, index) => (
                      <tr key={index}>
                        {result.columns.map((column) => (
                          <td key={column.key}>{row[column.key] ?? ''}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {result.rows.length > PREVIEW_ROWS ? (
              <p className="la-note">
                Showing the first {PREVIEW_ROWS} of {result.rows.length} rows. Download the CSV for all of them.
              </p>
            ) : null}
          </section>
        ) : null}
      </div>
    </div>
  );
}
