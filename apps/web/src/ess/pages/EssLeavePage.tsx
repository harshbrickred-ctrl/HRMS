import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  Leaf,
  PenLine,
  Scale,
  Sparkles,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import { showToast } from '../../ui/toast';
import {
  applyLeaveRequest,
  fetchMyLeave,
  leaveHalfLabel,
  withdrawLeaveRequest,
  type LeaveBalanceDto,
  type LeaveCycleDto,
  type LeaveRequestDto,
  type LeaveTypeDto,
} from '../../workspace/leaveApi';
import { StatusChip } from '../components/StatusChip';
import { localToday } from '../mock/EssDataContext';
import { workingDaysBetween } from '../mock/essMock';

function shiftIso(iso: string, days: number) {
  const date = new Date(`${iso}T12:00:00`);
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

type Section = 'apply' | 'requests' | 'balances' | 'calendar';

const SECTIONS: Array<{ id: Section; label: string; hint: string; icon: LucideIcon }> = [
  { id: 'apply', label: 'Apply', hint: 'New request', icon: PenLine },
  { id: 'requests', label: 'Requests', hint: 'Track status', icon: Clock3 },
  { id: 'balances', label: 'Balances', hint: 'Quota left', icon: Scale },
  { id: 'calendar', label: 'Holidays', hint: 'Company days', icon: CalendarDays },
];

function formatDate(iso: string) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function formatShort(iso: string) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

function formatDays(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function meterShare(part: number, entitled: number) {
  if (entitled <= 0) return 0;
  return Math.min(100, Math.max(0, (part / entitled) * 100));
}

function rangeLabel(start: string, end: string) {
  if (start === end) return formatDate(start);
  return `${formatShort(start)} – ${formatDate(end)}`;
}

function isSection(value: string | null): value is Section {
  return value === 'apply' || value === 'requests' || value === 'balances' || value === 'calendar';
}

export function EssLeavePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const querySection = searchParams.get('section');
  const section: Section = isSection(querySection) ? querySection : 'apply';
  const [balances, setBalances] = useState<LeaveBalanceDto[]>([]);
  const [requests, setRequests] = useState<LeaveRequestDto[]>([]);
  const [holidays, setHolidays] = useState<Array<{ date: string; name: string }>>([]);
  const [types, setTypes] = useState<LeaveTypeDto[]>([]);
  const [cycle, setCycle] = useState<LeaveCycleDto | null>(null);
  const [typeCode, setTypeCode] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [fromHalfStart, setFromHalfStart] = useState(false);
  const [fromHalfEnd, setFromHalfEnd] = useState(false);
  const [toHalfStart, setToHalfStart] = useState(false);
  const [toHalfEnd, setToHalfEnd] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [requestTab, setRequestTab] = useState<'Pending' | 'Approved' | 'Withdrawn' | 'Rejected' | 'Cancelled'>(
    'Pending',
  );
  const sameDay = Boolean(startDate) && (!endDate || startDate === endDate);
  const fromIsHalf = fromHalfStart !== fromHalfEnd;
  const toIsHalf = !sameDay && toHalfStart !== toHalfEnd;
  useEffect(() => {
    if (sameDay && (toHalfStart || toHalfEnd)) {
      setToHalfStart(false);
      setToHalfEnd(false);
    }
  }, [sameDay, toHalfStart, toHalfEnd]);

  function openSection(next: Section) {
    const nextParams = new URLSearchParams(searchParams);
    if (next === 'apply') nextParams.delete('section');
    else nextParams.set('section', next);
    setSearchParams(nextParams, { replace: true });
  }

  function load() {
    fetchMyLeave()
      .then((data) => {
        setBalances(data.balances);
        setRequests(data.requests);
        setHolidays(data.holidays);
        setTypes(data.types);
        setCycle(data.cycle);
        setTypeCode((current) => {
          if (current && data.types.some((item) => item.code === current)) return current;
          return data.types[0]?.code ?? '';
        });
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load leave.'))
      .finally(() => setLoaded(true));
  }

  useEffect(() => {
    load();
  }, []);

  const selectedType = types.find((type) => type.code === typeCode);
  const previewDays = useMemo(() => {
    if (!startDate || !endDate) return 0;
    return workingDaysBetween(
      startDate,
      endDate,
      holidays,
      fromIsHalf,
      toIsHalf,
      Boolean(selectedType?.sandwichRule),
    );
  }, [startDate, endDate, holidays, fromIsHalf, toIsHalf, selectedType?.sandwichRule]);

  const selectedBalance = balances.find((balance) => balance.code === typeCode);
  const countedBalances = balances.filter((balance) => balance.usesBalance !== false);
  const featured = countedBalances.slice(0, 2);
  const pending = requests.filter((request) => request.status === 'Pending');
  const uncapped = selectedType ? !selectedType.usesBalance : false;
  const balanceAfter =
    !selectedBalance || uncapped ? null : Math.max(0, selectedBalance.available - previewDays);
  const today = localToday();
  const earliestStart =
    selectedType && selectedType.pastDays !== null ? shiftIso(today, -selectedType.pastDays) : undefined;
  const latestStart =
    selectedType && selectedType.futureDays !== null ? shiftIso(today, selectedType.futureDays) : undefined;
  const upcomingHolidays = holidays
    .filter((holiday) => holiday.date.slice(0, 10) >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const nextHoliday = upcomingHolidays[0];
  const totalAvailable = countedBalances
    .filter((item) => item.isPaid !== false)
    .reduce((sum, item) => sum + item.available, 0);

  const months = useMemo(() => {
    const groups = new Map<string, { date: string; name: string }[]>();
    for (const holiday of upcomingHolidays) {
      const label = new Date(`${holiday.date.slice(0, 10)}T12:00:00`).toLocaleDateString('en-IN', {
        month: 'long',
        year: 'numeric',
      });
      const list = groups.get(label) ?? [];
      list.push(holiday);
      groups.set(label, list);
    }
    return [...groups.entries()];
  }, [upcomingHolidays]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await applyLeaveRequest({
        code: typeCode,
        fromDate: startDate,
        toDate: endDate || startDate,
        halfDayStart: fromIsHalf,
        halfDayEnd: toIsHalf,
        fromHalfStart,
        fromHalfEnd,
        toHalfStart: sameDay ? false : toHalfStart,
        toHalfEnd: sameDay ? false : toHalfEnd,
        reason,
      });
      setStartDate('');
      setEndDate('');
      setReason('');
      setFromHalfStart(false);
      setFromHalfEnd(false);
      setToHalfStart(false);
      setToHalfEnd(false);
      openSection('requests');
      load();
      showToast('Leave request submitted.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not submit leave.');
    } finally {
      setSubmitting(false);
    }
  }

  async function onWithdraw(id: string) {
    setWithdrawingId(id);
    try {
      const data = await withdrawLeaveRequest(id);
      setBalances(data.balances);
      setRequests(data.requests);
      setHolidays(data.holidays);
      showToast('Leave request withdrawn.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not withdraw leave.');
    } finally {
      setWithdrawingId(null);
    }
  }

  return (
    <div className="ess-section-stack ess-leave">
      <header className="ess-leave-hero">
        <div className="ess-leave-hero-copy">
          <p className="ess-leave-kicker">
            <Leaf size={14} aria-hidden /> Time off
          </p>
          <h1>Leave</h1>
          <p className="ess-lead">
            Check balances, apply for time off, and track approvals in one place.
          </p>
        </div>
        <div className="ess-leave-hero-stats" aria-label="Leave summary">
          <article className="ess-leave-stat">
            <span className="ess-leave-stat-label">Available</span>
            <strong>{formatDays(totalAvailable)}</strong>
            <span className="ess-muted">{cycle ? `Leave year ${cycle.label}` : 'Across paid types'}</span>
          </article>
          {featured.map((balance) => (
            <article key={balance.code} className="ess-leave-stat">
              <span className="ess-leave-stat-label">{balance.type}</span>
              <strong>{formatDays(balance.available)}</strong>
              <span className="ess-muted">of {formatDays(balance.entitled)} entitled</span>
            </article>
          ))}
          <article className="ess-leave-stat">
            <span className="ess-leave-stat-label">Pending</span>
            <strong>{pending.length}</strong>
            <span className="ess-muted">
              {pending.length === 1 ? 'awaiting manager' : 'awaiting manager'}
            </span>
          </article>
        </div>
      </header>

      <div className="ess-leave-banner">
        <CalendarDays size={16} aria-hidden />
        {nextHoliday ? (
          <p>
            Next holiday <strong>{nextHoliday.name}</strong>
            <span> · {formatDate(nextHoliday.date)}</span>
          </p>
        ) : (
          <p>No upcoming holidays on the company calendar.</p>
        )}
        {pending.length > 0 ? (
          <button type="button" className="ess-btn ess-btn-ghost" onClick={() => openSection('requests')}>
            Review pending
          </button>
        ) : null}
      </div>

      {error ? <p className="ess-alert">{error}</p> : null}

      <nav className="ess-leave-tabs" role="tablist" aria-label="Leave sections">
        {SECTIONS.map(({ id, label, hint, icon: Icon }) => {
          const active = section === id;
          const count = id === 'requests' ? pending.length : 0;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`ess-leave-tab${active ? ' is-active' : ''}`}
              onClick={() => openSection(id)}
            >
              <span className="ess-leave-tab-icon" aria-hidden>
                <Icon size={16} strokeWidth={2.1} />
              </span>
              <span className="ess-leave-tab-copy">
                <span className="ess-leave-tab-label">
                  {label}
                  {count > 0 ? <span className="ess-leave-tab-count">{count}</span> : null}
                </span>
                <span className="ess-leave-tab-hint">{hint}</span>
              </span>
            </button>
          );
        })}
      </nav>

      {!loaded ? <p className="ess-muted">Loading leave…</p> : null}

      {section === 'apply' && loaded ? (
        <section className="ess-leave-apply">
          <form className="ess-panel ess-leave-form" onSubmit={(event) => void onSubmit(event)}>
            <div className="ess-panel-head">
              <h2>Apply for leave</h2>
              <span className="ess-muted">Manager approval required</span>
            </div>

            <fieldset className="ess-leave-types">
              <legend>Leave type</legend>
              <div className="ess-leave-type-grid" role="radiogroup" aria-label="Leave type">
                {types.map((type) => {
                  const selected = type.code === typeCode;
                  const balance = balances.find((item) => item.code === type.code);
                  return (
                    <button
                      key={type.code}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`ess-leave-type${selected ? ' is-selected' : ''}`}
                      onClick={() => setTypeCode(type.code)}
                    >
                      <span className="ess-leave-type-code">{type.code}</span>
                      <strong>{type.name}</strong>
                      <span className="ess-muted">
                        {!type.usesBalance
                          ? type.isPaid
                            ? 'No limit'
                            : 'Unpaid'
                          : `${formatDays(balance?.available ?? 0)} available`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="ess-leave-dates">
              <div className="ess-field">
                <label htmlFor="leave-start">From</label>
                <input
                  id="leave-start"
                  type="date"
                  min={earliestStart}
                  max={latestStart}
                  value={startDate}
                  onChange={(event) => {
                    const value = event.target.value;
                    setStartDate(value);
                    if (!endDate || endDate < value) setEndDate(value);
                  }}
                  required
                />
              </div>
              <div className="ess-field">
                <label htmlFor="leave-end">To</label>
                <input
                  id="leave-end"
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(event) => setEndDate(event.target.value)}
                  required
                />
              </div>
            </div>

            {selectedType && !selectedType.allowHalfDay ? (
              <p className="ess-muted">{selectedType.name} is taken in full days only.</p>
            ) : null}
            <div className="ess-leave-dates" hidden={Boolean(selectedType && !selectedType.allowHalfDay)}>
              <div>
                <span className="ess-leave-half-label">From half day</span>
                <div className="ess-leave-halfdays">
                  <button
                    type="button"
                    className={`ess-leave-toggle${fromHalfStart ? ' is-on' : ''}`}
                    aria-pressed={fromHalfStart}
                    onClick={() => {
                      setFromHalfStart((value) => !value);
                      setFromHalfEnd(false);
                    }}
                  >
                    Half Day Start
                  </button>
                  <button
                    type="button"
                    className={`ess-leave-toggle${fromHalfEnd ? ' is-on' : ''}`}
                    aria-pressed={fromHalfEnd}
                    onClick={() => {
                      setFromHalfEnd((value) => !value);
                      setFromHalfStart(false);
                    }}
                  >
                    Half Day End
                  </button>
                </div>
              </div>
              <div>
                <span className="ess-leave-half-label">To half day</span>
                <div className="ess-leave-halfdays">
                  <button
                    type="button"
                    className={`ess-leave-toggle${toHalfStart ? ' is-on' : ''}`}
                    aria-pressed={toHalfStart}
                    disabled={sameDay}
                    onClick={() => {
                      setToHalfStart((value) => !value);
                      setToHalfEnd(false);
                    }}
                  >
                    Half Day Start
                  </button>
                  <button
                    type="button"
                    className={`ess-leave-toggle${toHalfEnd ? ' is-on' : ''}`}
                    aria-pressed={toHalfEnd}
                    disabled={sameDay}
                    onClick={() => {
                      setToHalfEnd((value) => !value);
                      setToHalfStart(false);
                    }}
                  >
                    Half Day End
                  </button>
                </div>
              </div>
            </div>
            {selectedType && !selectedType.allowHalfDay ? null : (
              <p className="ess-muted">
                {sameDay
                  ? 'On one day, choose Half Day Start or Half Day End on From.'
                  : 'From and To each have their own Half Day Start and Half Day End. Pick one half per date.'}
              </p>
            )}
            {selectedType && (selectedType.minNoticeDays > 0 || selectedType.maxConsecutiveDays) ? (
              <p className="ess-muted">
                {[
                  selectedType.minNoticeDays > 0
                    ? `Apply at least ${selectedType.minNoticeDays} day(s) ahead.`
                    : '',
                  selectedType.maxConsecutiveDays
                    ? `Longest stretch is ${selectedType.maxConsecutiveDays} day(s).`
                    : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              </p>
            ) : null}

            <div className="ess-field">
              <label htmlFor="leave-reason">
                {selectedType?.requiresReason ? 'Reason' : 'Reason (optional)'}
              </label>
              <textarea
                id="leave-reason"
                required={Boolean(selectedType?.requiresReason)}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Briefly explain why you need this leave"
                rows={3}
              />
            </div>

            <div className="ess-leave-form-actions">
              <button type="submit" className="ess-btn ess-btn-primary" disabled={submitting || !startDate || !typeCode}>
                {submitting ? 'Submitting…' : 'Submit request'}
              </button>
              <button
                type="button"
                className="ess-btn"
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                  setReason('');
                  setFromHalfStart(false);
                  setFromHalfEnd(false);
                  setToHalfStart(false);
                  setToHalfEnd(false);
                }}
              >
                Clear
              </button>
            </div>
          </form>

          <aside className="ess-panel ess-leave-summary">
            <div className="ess-panel-head">
              <h2>Request preview</h2>
              <Sparkles size={16} aria-hidden />
            </div>
            <div className="ess-leave-summary-stat">
              <span>Type</span>
              <strong>{selectedType?.name ?? '—'}</strong>
            </div>
            <div className="ess-leave-summary-stat">
              <span>Dates</span>
              <strong>{startDate && endDate ? rangeLabel(startDate, endDate) : 'Pick dates'}</strong>
            </div>
            <div className="ess-leave-summary-stat">
              <span>Working days</span>
              <strong>{formatDays(previewDays)}</strong>
            </div>
            <div className="ess-leave-summary-stat">
              <span>Balance after</span>
              <strong>
                {balanceAfter == null
                  ? uncapped
                    ? 'No balance kept'
                    : '—'
                  : `${formatDays(balanceAfter)} left`}
              </strong>
            </div>
            {leaveHalfLabel({
              startDate: startDate || endDate || 'x',
              endDate: endDate || startDate || 'x',
              fromHalfStart,
              fromHalfEnd,
              toHalfStart: sameDay ? false : toHalfStart,
              toHalfEnd: sameDay ? false : toHalfEnd,
            }) ? (
              <p className="ess-leave-summary-note ess-muted">
                {leaveHalfLabel({
                  startDate: startDate || endDate || 'x',
                  endDate: endDate || startDate || 'x',
                  fromHalfStart,
                  fromHalfEnd,
                  toHalfStart: sameDay ? false : toHalfStart,
                  toHalfEnd: sameDay ? false : toHalfEnd,
                })}
              </p>
            ) : null}
            <p className="ess-leave-summary-note ess-muted">
              Weekends and holidays are excluded from the day count.
            </p>
          </aside>
        </section>
      ) : null}

      {section === 'requests' && loaded ? (
        <section className="ess-panel ess-leave-requests">
          <div className="ess-panel-head">
            <h2>My requests</h2>
            <span className="ess-muted">{requests.length} total</span>
          </div>
          {requests.length === 0 ? (
            <div className="ess-leave-empty">
              <Clock3 size={20} aria-hidden />
              <p>No leave requests yet. Apply when you need time off.</p>
              <button type="button" className="ess-btn ess-btn-primary" onClick={() => openSection('apply')}>
                Apply leave
              </button>
            </div>
          ) : (
            <>
              <div className="ess-tabs" role="tablist" aria-label="Request status">
                {(['Pending', 'Approved', 'Withdrawn', 'Rejected', 'Cancelled'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={requestTab === tab}
                    className={requestTab === tab ? 'ess-tab is-active' : 'ess-tab'}
                    onClick={() => setRequestTab(tab)}
                  >
                    {tab === 'Withdrawn' ? 'Withdraw' : tab}
                  </button>
                ))}
              </div>
              {requests.filter((request) => request.status === requestTab).length === 0 ? (
                <p className="ess-empty">No {requestTab.toLowerCase()} leave.</p>
              ) : (
                <RequestList
                  requests={requests.filter((request) => request.status === requestTab)}
                  withdrawingId={withdrawingId}
                  onWithdraw={onWithdraw}
                />
              )}
            </>
          )}
        </section>
      ) : null}

      {section === 'balances' && loaded ? (
        <section className="ess-leave-balances">
          {cycle ? <p className="ess-muted">Leave year {cycle.label}. Days still available update as leave is approved.</p> : null}
          {countedBalances.map((balance) => (
            <article key={balance.code} className="ess-panel ess-leave-balance-card">
              <header>
                <span className="ess-leave-type-code">{balance.code}</span>
                <h2>{balance.type}</h2>
              </header>
              <p className="ess-leave-available">
                {formatDays(balance.available)}
                <span>available</span>
              </p>
              <div className="ess-leave-meter" aria-hidden>
                <span
                  className="ess-leave-meter-used"
                  style={{ width: `${meterShare(balance.used, balance.entitled)}%` }}
                />
                <span
                  className="ess-leave-meter-pending"
                  style={{ width: `${meterShare(balance.pending, balance.entitled)}%` }}
                />
              </div>
              <dl className="ess-leave-balance-meta">
                <div>
                  <dt>Entitled</dt>
                  <dd>{formatDays(balance.entitled)}</dd>
                </div>
                <div>
                  <dt>Used</dt>
                  <dd>{formatDays(balance.used)}</dd>
                </div>
                <div>
                  <dt>Pending</dt>
                  <dd>{formatDays(balance.pending)}</dd>
                </div>
              </dl>
            </article>
          ))}
        </section>
      ) : null}

      {section === 'calendar' && loaded ? (
        <section className="ess-panel ess-leave-calendar">
          <div className="ess-panel-head">
            <h2>Holiday calendar</h2>
            <span className="ess-muted">{upcomingHolidays.length} upcoming</span>
          </div>
          {months.length === 0 ? (
            <p className="ess-empty">No upcoming holidays.</p>
          ) : (
            <div className="ess-leave-months">
              {months.map(([label, list]) => (
                <div key={label} className="ess-leave-month-block">
                  <h3 className="ess-leave-month">{label}</h3>
                  <ul className="ess-leave-holiday-list">
                    {list.map((holiday) => (
                      <li key={holiday.date} className="ess-leave-holiday">
                        <span className="ess-leave-holiday-day">{formatShort(holiday.date)}</span>
                        <strong>{holiday.name}</strong>
                        <span className="ess-muted">
                          {new Date(`${holiday.date}T12:00:00`).toLocaleDateString('en-IN', {
                            weekday: 'long',
                          })}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}

function RequestList({
  requests,
  withdrawingId,
  onWithdraw,
}: {
  requests: LeaveRequestDto[];
  withdrawingId: string | null;
  onWithdraw: (id: string) => void;
}) {
  return (
    <ul className="ess-leave-request-list">
      {requests.map((request) => (
        <li key={request.id} className={`ess-leave-request is-${request.status.toLowerCase()}`}>
          <div className="ess-leave-request-head">
            <div>
              <strong>{request.type}</strong>
              <span className="ess-leave-request-code">{request.code || request.typeCode}</span>
            </div>
            <StatusChip status={request.status} />
          </div>
          <p className="ess-leave-request-range">{rangeLabel(request.startDate, request.endDate)}</p>
          <p className="ess-muted">
            {formatDays(request.days)} day(s)
            {leaveHalfLabel(request) ? ` · ${leaveHalfLabel(request)}` : ''}
            {request.reason ? ` · ${request.reason}` : ''}
          </p>
          {request.status === 'Cancelled' && request.cancelReason ? (
            <p className="ess-leave-decision">
              <CheckCircle2 size={14} aria-hidden />
              Cancelled by HR: {request.cancelReason}
            </p>
          ) : null}
          {request.decisionNote ? (
            <p className="ess-leave-decision">
              <CheckCircle2 size={14} aria-hidden />
              {request.decisionNote}
            </p>
          ) : null}
          {request.status === 'Pending' ? (
            <div className="ess-leave-request-actions">
              <button
                type="button"
                className="ess-btn"
                disabled={withdrawingId === request.id}
                onClick={() => onWithdraw(request.id)}
              >
                <Undo2 size={14} aria-hidden />
                {withdrawingId === request.id ? 'Withdrawing…' : 'Withdraw'}
              </button>
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
