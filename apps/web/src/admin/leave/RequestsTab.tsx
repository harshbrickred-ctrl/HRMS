import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { EmployeePhoto } from '../../ess/components/EmployeePhoto';
import { StatusChip } from '../../ess/components/StatusChip';
import { showToast } from '../../ui/toast';
import { fetchHrEmployees, type HrEmployee } from '../api/workforceApi';
import { RejectLeaveButton } from './RejectLeaveButton';
import {
  applyForEmployee,
  cancelRequest,
  decideRequest,
  fetchRequests,
  type AdminRequest,
} from './leaveAdminApi';
import { Alert, Empty, Field, dateRange, formatDate, messageOf, type AdminContext } from './shared';

const STATUS_FILTERS = ['Pending', 'Approved', 'Rejected', 'Withdrawn', 'Cancelled', 'All'] as const;

type Half = 'none' | 'start' | 'end';

export function RequestsTab({ ctx }: { ctx: AdminContext }) {
  const [status, setStatus] = useState<string>('Pending');
  const [search, setSearch] = useState('');
  const [typeId, setTypeId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [requests, setRequests] = useState<AdminRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [applying, setApplying] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchRequests({
        status: status === 'All' ? undefined : status,
        q: search.trim() || undefined,
        leaveTypeId: typeId || undefined,
        from: from || undefined,
        to: to || undefined,
      });
      setRequests(data.requests);
      setError(null);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }, [status, search, typeId, from, to]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), search ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [load, search]);

  async function onDecide(id: string, decision: 'Approved' | 'Rejected', note?: string) {
    setBusyId(id);
    setError(null);
    try {
      await decideRequest(id, decision, note);
      showToast(decision === 'Approved' ? 'Leave accepted.' : 'Leave rejected.', decision === 'Approved' ? 'ok' : 'danger');
      await load();
      ctx.refreshOverview();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusyId(null);
    }
  }

  async function onCancel(event: FormEvent, id: string) {
    event.preventDefault();
    setBusyId(id);
    setError(null);
    try {
      await cancelRequest(id, cancelReason.trim());
      showToast('Leave cancelled. The days went back to the balance.');
      setCancelling(null);
      setCancelReason('');
      await load();
      ctx.refreshOverview();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="la-stack">
      <section className="la-panel">
        <div className="la-panel-head">
          <div>
            <h2>Leave requests</h2>
            <p>Approve, reject or cancel leave for anyone in the company.</p>
          </div>
          <button type="button" className="ess-btn ess-btn-primary" onClick={() => setApplying((on) => !on)}>
            {applying ? 'Close' : 'Apply leave for someone'}
          </button>
        </div>

        {applying ? (
          <ApplyForm
            ctx={ctx}
            onDone={() => {
              setApplying(false);
              void load();
              ctx.refreshOverview();
            }}
          />
        ) : null}

        <div className="la-filters">
          <div className="la-seg" role="tablist" aria-label="Status">
            {STATUS_FILTERS.map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={status === item}
                className={status === item ? 'is-on' : undefined}
                onClick={() => setStatus(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <input
            type="search"
            className="la-input"
            placeholder="Search name or code"
            aria-label="Search people"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <select className="la-input" aria-label="Leave type" value={typeId} onChange={(event) => setTypeId(event.target.value)}>
            <option value="">All leave types</option>
            {ctx.types.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </select>
          <input className="la-input" type="date" aria-label="From date" value={from} onChange={(event) => setFrom(event.target.value)} />
          <input className="la-input" type="date" aria-label="To date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} />
        </div>

        <Alert error={error} />
        {loading && requests.length === 0 ? <Empty>Loading requests…</Empty> : null}
        {!loading && requests.length === 0 ? <Empty>No leave requests match these filters.</Empty> : null}

        {requests.length > 0 ? (
          <div className="la-table-wrap">
            <table className="la-table">
              <thead>
                <tr>
                  <th>Person</th>
                  <th>Leave</th>
                  <th>Dates</th>
                  <th className="num">Days</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="la-person">
                        <EmployeePhoto src={item.person?.photo ?? ''} name={item.person?.name ?? ''} size="sm" />
                        <span>
                          <strong>{item.person?.name ?? 'Employee'}</strong>
                          <small>
                            {item.person?.employeeCode}
                            {item.department ? ` · ${item.department}` : ''}
                          </small>
                        </span>
                      </div>
                    </td>
                    <td>
                      <strong>{item.type}</strong>
                      <small>{item.reason || 'No reason given'}</small>
                      {item.status === 'Cancelled' && item.cancelReason ? (
                        <small>Cancelled: {item.cancelReason}</small>
                      ) : null}
                      {item.status === 'Rejected' && item.decisionNote ? (
                        <small>Rejected: {item.decisionNote}</small>
                      ) : null}
                    </td>
                    <td>
                      {dateRange(item.startDate, item.endDate)}
                      <small>Applied {formatDate(item.submittedAt)}</small>
                    </td>
                    <td className="num">{item.days}</td>
                    <td>
                      <StatusChip status={item.status} />
                    </td>
                    <td>
                      {item.status === 'Pending' ? (
                        <div className="la-actions">
                          <button
                            type="button"
                            className="ess-btn ess-btn-primary"
                            disabled={busyId === item.id}
                            onClick={() => void onDecide(item.id, 'Approved')}
                          >
                            Approve
                          </button>
                          <RejectLeaveButton
                            busy={busyId === item.id}
                            onReject={(note) => void onDecide(item.id, 'Rejected', note)}
                          />
                        </div>
                      ) : null}
                      {item.canCancel ? (
                        cancelling === item.id ? (
                          <form className="la-cancel" onSubmit={(event) => void onCancel(event, item.id)}>
                            <textarea
                              rows={2}
                              required
                              minLength={3}
                              placeholder="Why is this approved leave being cancelled?"
                              value={cancelReason}
                              onChange={(event) => setCancelReason(event.target.value)}
                            />
                            <div className="la-actions">
                              <button
                                type="submit"
                                className="ess-btn ess-btn-danger"
                                disabled={busyId === item.id || cancelReason.trim().length < 3}
                              >
                                Cancel leave
                              </button>
                              <button type="button" className="ess-btn" onClick={() => setCancelling(null)}>
                                Keep
                              </button>
                            </div>
                          </form>
                        ) : (
                          <button
                            type="button"
                            className="ess-btn ess-btn-ghost"
                            onClick={() => {
                              setCancelling(item.id);
                              setCancelReason('');
                            }}
                          >
                            Cancel leave
                          </button>
                        )
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function ApplyForm({ ctx, onDone }: { ctx: AdminContext; onDone: () => void }) {
  const [people, setPeople] = useState<HrEmployee[]>([]);
  const [employeeId, setEmployeeId] = useState('');
  const activeTypes = ctx.types.filter((type) => type.active);
  const [code, setCode] = useState(activeTypes[0]?.code ?? '');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [fromHalf, setFromHalf] = useState<Half>('none');
  const [toHalf, setToHalf] = useState<Half>('none');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sameDay = Boolean(fromDate) && (!toDate || fromDate === toDate);
  const selected = activeTypes.find((type) => type.code === code);

  useEffect(() => {
    void fetchHrEmployees()
      .then((rows) =>
        setPeople([...rows].sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`))),
      )
      .catch((err) => setError(messageOf(err)));
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await applyForEmployee({
        employeeId,
        code,
        fromDate,
        toDate: toDate || fromDate,
        fromHalfStart: fromHalf === 'start',
        fromHalfEnd: fromHalf === 'end',
        toHalfStart: sameDay ? false : toHalf === 'start',
        toHalfEnd: sameDay ? false : toHalf === 'end',
        reason,
      });
      showToast('Leave applied. It is waiting for approval below.');
      onDone();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="la-form" onSubmit={(event) => void onSubmit(event)}>
      <p className="la-note">
        Admin can apply leave on a past date for someone. Employees cannot back-date unless the leave type allows it.
      </p>
      <div className="la-grid">
        <Field label="Person">
          <select value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} required>
            <option value="">Choose a person</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.firstName} {person.lastName} ({person.employeeCode})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Leave type">
          <select value={code} onChange={(event) => setCode(event.target.value)} required>
            {activeTypes.map((type) => (
              <option key={type.id} value={type.code}>
                {type.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="From">
          <input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} required />
        </Field>
        <Field label="To">
          <input type="date" value={toDate} min={fromDate || undefined} onChange={(event) => setToDate(event.target.value)} />
        </Field>
        {selected?.allowHalfDay === false ? null : (
          <>
            <Field label="First day">
              <select value={fromHalf} onChange={(event) => setFromHalf(event.target.value as Half)}>
                <option value="none">Full day</option>
                <option value="start">Half Day Start</option>
                <option value="end">Half Day End</option>
              </select>
            </Field>
            <Field label="Last day">
              <select value={sameDay ? 'none' : toHalf} disabled={sameDay} onChange={(event) => setToHalf(event.target.value as Half)}>
                <option value="none">Full day</option>
                <option value="start">Half Day Start</option>
                <option value="end">Half Day End</option>
              </select>
            </Field>
          </>
        )}
        <Field label={selected?.requiresReason ? 'Reason' : 'Reason (optional)'} wide>
          <textarea rows={2} value={reason} required={selected?.requiresReason} onChange={(event) => setReason(event.target.value)} />
        </Field>
      </div>
      <Alert error={error} />
      <div className="la-actions">
        <button type="submit" className="ess-btn ess-btn-primary" disabled={busy || !employeeId || !fromDate}>
          {busy ? 'Applying…' : 'Apply leave'}
        </button>
      </div>
    </form>
  );
}
