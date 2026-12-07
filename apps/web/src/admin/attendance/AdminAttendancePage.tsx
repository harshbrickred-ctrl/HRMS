import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EmployeePhoto } from '../../ess/components/EmployeePhoto';
import { StatusChip } from '../../ess/components/StatusChip';
import { showToast } from '../../ui/toast';
import {
  createDevice,
  downloadRegister,
  enrollDevice,
  fetchAttendanceExceptions,
  fetchAttendancePay,
  fetchAttendancePeriod,
  fetchDevices,
  fetchHolidays,
  fetchShifts,
  fetchUnmatchedPunches,
  lockAttendancePeriod,
  mapUnmatchedPunch,
  overrideDay,
  uiStatus,
  type AttendanceDayDto,
} from '../api/attendanceApi';
import { fetchHrEmployees } from '../api/workforceApi';
import { Alert, Empty, Field, formatDate, formatDateTime, formatDays, Loading, messageOf, Page, Panel, Stats, Tabs, useLoad } from '../kit';

const TABS = [
  { id: 'pay', label: 'Payable days' },
  { id: 'exceptions', label: 'Exceptions' },
  { id: 'unmatched', label: 'Unmatched punches' },
  { id: 'shifts', label: 'Shifts and holidays' },
  { id: 'devices', label: 'Devices' },
  { id: 'month', label: 'Register and lock' },
] as const;
type TabId = (typeof TABS)[number]['id'];

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function AdminAttendancePage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find((item) => item.id === params.get('tab'))?.id ?? 'pay') as TabId;
  const [monthValue, setMonthValue] = useState(currentMonth());
  const [year, month] = monthValue.split('-').map(Number);

  const pay = useLoad(() => fetchAttendancePay(year, month), [year, month]);
  const exceptions = useLoad(() => fetchAttendanceExceptions(year, month), [year, month]);
  const unmatched = useLoad(fetchUnmatchedPunches);
  const period = useLoad(() => fetchAttendancePeriod(year, month), [year, month]);
  const people = useLoad(fetchHrEmployees);

  const tabs = TABS.map((item) => ({
    ...item,
    badge: item.id === 'exceptions' ? exceptions.data?.length : item.id === 'unmatched' ? unmatched.data?.length : undefined,
  }));

  return (
    <Page
      title="Attendance"
      subtitle="Payable days, exceptions, devices and the month lock."
      actions={
        <input
          type="month"
          className="la-input"
          aria-label="Month"
          value={monthValue}
          onChange={(event) => event.target.value && setMonthValue(event.target.value)}
        />
      }
    >
      <Tabs tabs={tabs} value={tab} onChange={(id) => setParams({ tab: id }, { replace: true })} label="Attendance sections" />
      {tab === 'pay' ? <PayTab load={pay} year={year} month={month} /> : null}
      {tab === 'exceptions' ? (
        <ExceptionsTab rows={exceptions.data ?? []} error={exceptions.error} loading={exceptions.loading} onChanged={() => void exceptions.reload()} />
      ) : null}
      {tab === 'unmatched' ? (
        <UnmatchedTab
          rows={unmatched.data ?? []}
          error={unmatched.error}
          loading={unmatched.loading}
          people={(people.data ?? []).map((person) => ({ id: person.id, label: `${person.employeeCode} · ${person.firstName} ${person.lastName}` }))}
          onChanged={() => void unmatched.reload()}
        />
      ) : null}
      {tab === 'shifts' ? <ShiftsTab /> : null}
      {tab === 'devices' ? (
        <DevicesTab people={(people.data ?? []).map((person) => ({ id: person.id, label: `${person.employeeCode} · ${person.firstName} ${person.lastName}` }))} />
      ) : null}
      {tab === 'month' ? (
        <MonthTab
          year={year}
          month={month}
          status={period.data?.status ?? 'open'}
          lockedAt={period.data?.lockedAt ?? null}
          error={period.error}
          onChanged={() => void period.reload()}
        />
      ) : null}
    </Page>
  );
}

function PayTab({ load, year, month }: { load: ReturnType<typeof useLoad<Awaited<ReturnType<typeof fetchAttendancePay>>>>; year: number; month: number }) {
  const rows = load.data?.rows ?? [];
  return (
    <Panel
      title={`Payable days, ${year}-${String(month).padStart(2, '0')}`}
      note="Check this before payroll runs. Payable days are present plus paid leave. Weekends and holidays are not working days, and a day with no row counts as present until you mark it."
    >
      <Alert error={load.error} />
      {load.loading && !load.data ? <Loading what="payable days" /> : null}
      {rows.length ? (
        <div className="la-table-wrap">
          <table className="la-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Working</th>
                <th>Present</th>
                <th>Paid leave</th>
                <th>Unpaid leave</th>
                <th>Payable</th>
                <th>Unmarked</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.employeeId}>
                  <td>
                    <strong>{row.name}</strong>
                    <small>{row.employeeCode}</small>
                    {row.note ? <small>{row.note}</small> : null}
                  </td>
                  <td>{formatDays(row.workingDays)}</td>
                  <td>{formatDays(row.present)}</td>
                  <td>{formatDays(row.paidLeave)}</td>
                  <td>{formatDays(row.unpaidLeave)}</td>
                  <td>
                    <strong>{formatDays(row.payableDays)}</strong>
                  </td>
                  <td>{row.unmarkedDays + row.missingPunchDays}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : load.loading ? null : (
        <Empty>No employees to verify.</Empty>
      )}
    </Panel>
  );
}

type ExceptionRow = Awaited<ReturnType<typeof fetchAttendanceExceptions>>[number];

function ExceptionsTab({
  rows,
  error,
  loading,
  onChanged,
}: {
  rows: ExceptionRow[];
  error: string | null;
  loading: boolean;
  onChanged: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [status, setStatus] = useState<'present' | 'absent' | 'leave'>('present');
  const [reason, setReason] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const selected = rows.find((row) => `${row.employeeId}:${row.date}` === selectedId) ?? rows[0] ?? null;

  async function onOverride(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    try {
      await overrideDay(selected.employeeId, selected.date, { status, reason });
      setReason('');
      setFailure(null);
      showToast('Day updated.');
      onChanged();
    } catch (err) {
      setFailure(messageOf(err));
    }
  }

  return (
    <div className="la-split">
      <Panel title="Needs a look" note="Days with a missing punch, or marked absent without leave.">
        <Alert error={error} />
        {loading && rows.length === 0 ? <Loading what="exceptions" /> : null}
        {!loading && rows.length === 0 ? <Empty>No exceptions this month.</Empty> : null}
        <ul className="la-list">
          {rows.map((row) => {
            const id = `${row.employeeId}:${row.date}`;
            return (
              <li key={id}>
                <button type="button" className={`la-rowlink${selected && id === `${selected.employeeId}:${selected.date}` ? ' is-on' : ''}`} onClick={() => setSelectedId(id)}>
                  <EmployeePhoto src={row.person?.photo ?? ''} name={row.person?.name ?? 'Employee'} size="sm" />
                  <span>
                    <strong>{row.person?.name ?? 'Employee'}</strong>
                    <small>
                      {uiStatus(row.status as AttendanceDayDto['status'])} · {formatDate(row.date)}
                    </small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Panel>
      <Panel title={selected ? (selected.person?.name ?? 'Employee') : 'Day detail'}>
        {selected ? (
          <>
            <p className="la-note">
              {selected.person?.employeeCode} · {formatDate(selected.date)} · <StatusChip status={uiStatus(selected.status as AttendanceDayDto['status'])} />
            </p>
            <Stats items={[['In', selected.checkIn ?? '-'], ['Out', selected.checkOut ?? '-'], ['Note', selected.note || '-']]} />
            <form className="la-form" onSubmit={(event) => void onOverride(event)}>
              <Field label="Set the day to">
                <select className="la-input" value={status} onChange={(event) => setStatus(event.target.value as typeof status)}>
                  <option value="present">Present</option>
                  <option value="absent">Absent</option>
                  <option value="leave">Leave</option>
                </select>
              </Field>
              <Field label="Reason" wide>
                <textarea className="la-input" value={reason} onChange={(event) => setReason(event.target.value)} required />
              </Field>
              <Alert error={failure} />
              <div className="la-actions">
                <button type="submit" className="ess-btn ess-btn-primary">
                  Save override
                </button>
              </div>
            </form>
          </>
        ) : (
          <Empty>Select an exception.</Empty>
        )}
      </Panel>
    </div>
  );
}

function UnmatchedTab({
  rows,
  error,
  loading,
  people,
  onChanged,
}: {
  rows: Awaited<ReturnType<typeof fetchUnmatchedPunches>>;
  error: string | null;
  loading: boolean;
  people: Array<{ id: string; label: string }>;
  onChanged: () => void;
}) {
  const [failure, setFailure] = useState<string | null>(null);

  async function onMap(punchId: string, employeeId: string) {
    try {
      await mapUnmatchedPunch(punchId, employeeId);
      setFailure(null);
      showToast('PIN mapped to the employee.');
      onChanged();
    } catch (err) {
      setFailure(messageOf(err));
    }
  }

  return (
    <Panel title="Unmatched punches" note="Device PINs that do not belong to anyone yet. Map each one to an employee.">
      <Alert error={error ?? failure} />
      {loading && rows.length === 0 ? <Loading what="punches" /> : null}
      {!loading && rows.length === 0 ? <Empty>Every punch maps to an employee.</Empty> : null}
      {rows.length ? (
        <div className="la-table-wrap">
          <table className="la-table">
            <thead>
              <tr>
                <th>PIN</th>
                <th>Time</th>
                <th>Device</th>
                <th>Map to</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((punch) => (
                <tr key={punch.id}>
                  <td>
                    <strong>{punch.pin}</strong>
                  </td>
                  <td>{punch.rawTimestamp}</td>
                  <td>{punch.deviceName ?? punch.serial}</td>
                  <td>
                    <select
                      className="la-input"
                      aria-label={`Map PIN ${punch.pin}`}
                      defaultValue=""
                      onChange={(event) => event.target.value && void onMap(punch.id, event.target.value)}
                    >
                      <option value="">Choose employee</option>
                      {people.map((person) => (
                        <option key={person.id} value={person.id}>
                          {person.label}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Panel>
  );
}

function ShiftsTab() {
  const shifts = useLoad(fetchShifts);
  const holidays = useLoad(fetchHolidays);
  return (
    <div className="la-stack">
      <Panel title="Shifts" note="Shift timings are read-only here.">
        <Alert error={shifts.error} />
        {shifts.data?.length ? (
          <div className="la-table-wrap">
            <table className="la-table">
              <thead>
                <tr>
                  <th>Shift</th>
                  <th>Hours</th>
                  <th>Break</th>
                </tr>
              </thead>
              <tbody>
                {shifts.data.map((shift) => (
                  <tr key={shift.id}>
                    <td>
                      <strong>{shift.name}</strong>
                      <small>{shift.code}</small>
                    </td>
                    <td>
                      {shift.startTime} to {shift.endTime}
                      {shift.overnight ? ' (overnight)' : ''}
                    </td>
                    <td>{shift.breakMinutes} min</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>No shifts defined.</Empty>
        )}
      </Panel>
      <Panel title="Holidays" note="Holidays are edited in Leave Admin so there is one calendar.">
        <Alert error={holidays.error} />
        <ul className="la-list">
          {(holidays.data ?? []).map((holiday) => (
            <li key={holiday.id} className="la-kv">
              <strong>{holiday.name}</strong>
              <span>
                {formatDate(holiday.date)}
                {holiday.locationName ? ` · ${holiday.locationName}` : ''}
              </span>
            </li>
          ))}
        </ul>
        <p className="la-note">
          <Link to="/admin/leave?tab=holidays">Manage holidays in Leave Admin</Link>
        </p>
      </Panel>
    </div>
  );
}

function DevicesTab({ people }: { people: Array<{ id: string; label: string }> }) {
  const devices = useLoad(fetchDevices);
  const [serial, setSerial] = useState('');
  const [name, setName] = useState('');
  const [deviceId, setDeviceId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [pin, setPin] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const list = devices.data?.devices ?? [];

  async function onDevice(event: FormEvent) {
    event.preventDefault();
    try {
      await createDevice({ serial, name, directionMode: 'inferred' });
      setSerial('');
      setName('');
      setFailure(null);
      showToast('Device registered. Point it at /api/v1/iclock/cdata.');
      await devices.reload();
    } catch (err) {
      setFailure(messageOf(err));
    }
  }

  async function onEnroll(event: FormEvent) {
    event.preventDefault();
    try {
      await enrollDevice(deviceId || list[0]?.id || '', employeeId, pin);
      setPin('');
      setFailure(null);
      showToast('Enrollment queued. The terminal picks it up on its next poll.');
      await devices.reload();
    } catch (err) {
      setFailure(messageOf(err));
    }
  }

  return (
    <div className="la-split">
      <Panel title="eSSL devices" note="Devices push punches to /api/v1/iclock/cdata. Templates stay on the terminal.">
        <Alert error={devices.error ?? failure} />
        {list.length === 0 && !devices.loading ? <Empty>No devices registered.</Empty> : null}
        <ul className="la-list">
          {list.map((device) => (
            <li key={device.id} className="la-kv">
              <strong>{device.name}</strong>
              <span>
                {device.serial} · {device.directionMode} · last seen {device.lastSeenAt ? formatDateTime(device.lastSeenAt) : 'never'}
              </span>
              <small>{device.enrollments.length} enrolled</small>
            </li>
          ))}
        </ul>
      </Panel>
      <div className="la-stack">
        <Panel title="Register a device">
          <form className="la-form" onSubmit={(event) => void onDevice(event)}>
            <Field label="Serial">
              <input className="la-input" value={serial} onChange={(event) => setSerial(event.target.value)} required />
            </Field>
            <Field label="Name">
              <input className="la-input" value={name} onChange={(event) => setName(event.target.value)} required />
            </Field>
            <div className="la-actions">
              <button type="submit" className="ess-btn ess-btn-primary">
                Register device
              </button>
            </div>
          </form>
        </Panel>
        <Panel title="Enroll an employee">
          <form className="la-form" onSubmit={(event) => void onEnroll(event)}>
            <Field label="Device">
              <select className="la-input" value={deviceId} onChange={(event) => setDeviceId(event.target.value)}>
                {list.map((device) => (
                  <option key={device.id} value={device.id}>
                    {device.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Employee">
              <select className="la-input" value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} required>
                <option value="">Select</option>
                {people.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Device PIN">
              <input className="la-input" value={pin} onChange={(event) => setPin(event.target.value)} required />
            </Field>
            <div className="la-actions">
              <button type="submit" className="ess-btn" disabled={list.length === 0}>
                Queue enrollment
              </button>
            </div>
          </form>
        </Panel>
      </div>
    </div>
  );
}

function MonthTab({
  year,
  month,
  status,
  lockedAt,
  error,
  onChanged,
}: {
  year: number;
  month: number;
  status: 'open' | 'locked';
  lockedAt: string | null;
  error: string | null;
  onChanged: () => void;
}) {
  const [failure, setFailure] = useState<string | null>(null);

  async function onLock() {
    if (!window.confirm(`Lock ${year}-${String(month).padStart(2, '0')}? Locked days cannot be changed.`)) return;
    try {
      await lockAttendancePeriod(year, month);
      setFailure(null);
      showToast('Month locked.');
      onChanged();
    } catch (err) {
      setFailure(messageOf(err));
    }
  }

  return (
    <Panel title="Register and lock" note="Download the month register, then lock the month once payroll is settled.">
      <Alert error={error ?? failure} />
      <Stats items={[['Month', `${year}-${String(month).padStart(2, '0')}`], ['Status', status === 'locked' ? 'Locked' : 'Open'], ['Locked at', lockedAt ? formatDateTime(lockedAt) : '-']]} />
      <div className="la-actions">
        <button type="button" className="ess-btn" onClick={() => void downloadRegister(year, month)}>
          Download register (CSV)
        </button>
        <button type="button" className="ess-btn ess-btn-danger" disabled={status === 'locked'} onClick={() => void onLock()}>
          Lock month
        </button>
      </div>
    </Panel>
  );
}
