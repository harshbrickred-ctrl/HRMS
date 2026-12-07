import { useCallback, useEffect, useState } from 'react';
import { showToast } from '../../ui/toast';
import {
  closeYear,
  fetchSettings,
  fetchYearEndPreview,
  runAccrual,
  saveSettings,
  type LeaveSettings,
  type YearEndPreview,
} from './leaveAdminApi';
import { Alert, Empty, Field, formatDateTime, formatDays, messageOf, type AdminContext } from './shared';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function YearEndTab({ ctx }: { ctx: AdminContext }) {
  const [settings, setSettings] = useState<LeaveSettings | null>(null);
  const [startMonth, setStartMonth] = useState(4);
  const [preview, setPreview] = useState<YearEndPreview | null>(null);
  const [previewNote, setPreviewNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const next = await fetchSettings();
      setSettings(next);
      setStartMonth(next.leaveYearStartMonth);
      setError(null);
    } catch (err) {
      setError(messageOf(err));
    }
    try {
      setPreview(await fetchYearEndPreview());
      setPreviewNote(null);
    } catch (err) {
      setPreview(null);
      setPreviewNote(messageOf(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function onSaveYear() {
    setBusy(true);
    setError(null);
    try {
      await saveSettings(startMonth);
      showToast('Leave year saved.');
      await load();
      ctx.refreshOverview();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function onAccrual() {
    setBusy(true);
    setError(null);
    try {
      const result = await runAccrual();
      showToast(result.entries ? `${result.entries} credits added.` : 'Everything is already up to date.');
      await load();
      ctx.refreshOverview();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function onClose() {
    if (!preview) return;
    const ok = window.confirm(
      `Close ${preview.closing.label}? ${formatDays(preview.totals.carried)} days carry into ${preview.next.label} and ${formatDays(preview.totals.lapsed)} days lapse. This is recorded in the ledger.`,
    );
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      const result = await closeYear(preview.closing.start);
      showToast(`Year closed. ${result.carriedEntries} carried forward, ${result.lapsedEntries} lapsed.`);
      await load();
      ctx.refreshOverview();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  const visible = preview?.rows.filter((row) => row.carried > 0 || row.lapsed > 0) ?? [];

  return (
    <div className="la-stack">
      <section className="la-panel">
        <div className="la-panel-head">
          <div>
            <h2>Leave year and accrual</h2>
            <p>
              Days are credited by policy as the year goes on. The system catches up on its own every day, and you can
              run it now after changing a policy.
            </p>
          </div>
        </div>
        <Alert error={error} />
        {settings ? (
          <div className="la-grid">
            <Field label="Leave year starts in" hint={`Now in ${settings.cycle.label}. It cannot change once balances exist.`}>
              <select value={startMonth} onChange={(event) => setStartMonth(Number(event.target.value))}>
                {MONTHS.map((month, index) => (
                  <option key={month} value={index + 1}>
                    {month}
                  </option>
                ))}
              </select>
            </Field>
            <div className="la-field">
              <span>Last accrual run</span>
              <strong>{settings.lastAccrualAt ? formatDateTime(settings.lastAccrualAt) : 'Not run yet'}</strong>
            </div>
          </div>
        ) : null}
        <div className="la-actions">
          <button
            type="button"
            className="ess-btn ess-btn-primary"
            disabled={busy || !settings || startMonth === settings.leaveYearStartMonth}
            onClick={() => void onSaveYear()}
          >
            Save leave year
          </button>
          <button type="button" className="ess-btn" disabled={busy} onClick={() => void onAccrual()}>
            Run accrual now
          </button>
        </div>
      </section>

      <section className="la-panel">
        <div className="la-panel-head">
          <div>
            <h2>Year-end close{preview ? ` · ${preview.closing.label}` : ''}</h2>
            <p>
              Closing moves unused days into the next year up to each leave type&rsquo;s carry forward limit. Anything
              above the limit lapses. Nothing is lost silently: each step is a ledger entry you can see per person.
            </p>
          </div>
          {preview ? (
            <button
              type="button"
              className="ess-btn ess-btn-primary"
              disabled={busy || preview.totals.open === 0}
              onClick={() => void onClose()}
            >
              {preview.totals.open === 0 ? 'Already closed' : `Close ${preview.closing.label}`}
            </button>
          ) : null}
        </div>
        {previewNote ? <Empty>{previewNote}</Empty> : null}
        {preview ? (
          <>
            <dl className="la-stats">
              <div>
                <dt>Carry into {preview.next.label}</dt>
                <dd>{formatDays(preview.totals.carried)}</dd>
              </div>
              <div>
                <dt>Lapse</dt>
                <dd>{formatDays(preview.totals.lapsed)}</dd>
              </div>
              <div>
                <dt>Still to close</dt>
                <dd>{preview.totals.open}</dd>
              </div>
            </dl>
            {visible.length === 0 ? <Empty>No days to carry or lapse.</Empty> : null}
            {visible.length > 0 ? (
              <div className="la-table-wrap">
                <table className="la-table is-compact">
                  <thead>
                    <tr>
                      <th>Person</th>
                      <th>Leave type</th>
                      <th className="num">Entitled</th>
                      <th className="num">Used</th>
                      <th className="num">Left</th>
                      <th className="num">Carry</th>
                      <th className="num">Lapse</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((row) => (
                      <tr key={`${row.employeeId}:${row.leaveTypeId}`}>
                        <td>
                          <strong>{row.name}</strong>
                          <small>{row.employeeCode}</small>
                        </td>
                        <td>{row.type}</td>
                        <td className="num">{formatDays(row.entitled)}</td>
                        <td className="num">{formatDays(row.used)}</td>
                        <td className="num">{formatDays(row.closing)}</td>
                        <td className="num">{formatDays(row.carried)}</td>
                        <td className="num">{formatDays(row.lapsed)}</td>
                        <td>{row.closed ? 'Closed' : 'Open'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </>
        ) : null}
      </section>
    </div>
  );
}
