import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { showToast } from '../../ui/toast';
import {
  createAdminHoliday,
  deleteAdminHoliday,
  fetchAdminHolidays,
  importAdminHolidays,
  updateAdminHoliday,
  type AdminHoliday,
} from './leaveAdminApi';
import { Alert, Empty, Field, messageOf, type AdminContext } from './shared';

function weekday(iso: string) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

function monthLabel(iso: string) {
  const [year, month] = iso.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function HolidaysTab({ ctx }: { ctx: AdminContext }) {
  const thisYear = String(new Date().getFullYear());
  const [year, setYear] = useState(thisYear);
  const [years, setYears] = useState<string[]>([]);
  const [holidays, setHolidays] = useState<AdminHoliday[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminHoliday | null>(null);
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [locationId, setLocationId] = useState('');
  const [busy, setBusy] = useState(false);
  const [bulk, setBulk] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await fetchAdminHolidays(year);
      setHolidays(data.holidays);
      setYears(data.years);
      setError(null);
    } catch (err) {
      setError(messageOf(err));
    }
  }, [year]);

  useEffect(() => {
    void load();
  }, [load]);

  const yearOptions = useMemo(() => {
    const all = new Set([...years, thisYear, String(Number(thisYear) + 1), year]);
    return [...all].sort();
  }, [years, thisYear, year]);

  const groups = useMemo(() => {
    const map = new Map<string, AdminHoliday[]>();
    for (const holiday of holidays ?? []) {
      const key = holiday.date.slice(0, 7);
      map.set(key, [...(map.get(key) ?? []), holiday]);
    }
    return [...map.entries()];
  }, [holidays]);

  function startEdit(holiday: AdminHoliday | null) {
    setEditing(holiday);
    setDate(holiday?.date ?? '');
    setName(holiday?.name ?? '');
    setLocationId(holiday?.locationId ?? '');
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const body = { date, name: name.trim(), locationId: locationId || undefined };
    try {
      if (editing) await updateAdminHoliday(editing.id, body);
      else await createAdminHoliday(body);
      showToast(editing ? 'Holiday saved.' : 'Holiday added.');
      if (date.slice(0, 4) !== year) setYear(date.slice(0, 4));
      startEdit(null);
      await load();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(holiday: AdminHoliday) {
    if (!window.confirm(`Remove ${holiday.name} on ${holiday.date}?`)) return;
    try {
      await deleteAdminHoliday(holiday.id);
      showToast('Holiday removed.');
      if (editing?.id === holiday.id) startEdit(null);
      await load();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function onImport(event: FormEvent) {
    event.preventDefault();
    const items = bulk
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const match = line.match(/^(\d{4}-\d{2}-\d{2})[\s,;-]+(.+)$/);
        return match ? { date: match[1], name: match[2].trim() } : null;
      });
    if (items.some((item) => !item)) {
      setError('Each line must look like 2027-01-26, Republic Day.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await importAdminHolidays(items as Array<{ date: string; name: string }>);
      showToast(`${result.created} holidays added${result.skipped.length ? `, ${result.skipped.length} skipped` : ''}.`);
      if (result.skipped.length) {
        setError(`Skipped: ${result.skipped.map((item) => `${item.date} (${item.reason})`).join('; ')}`);
      }
      setBulk('');
      await load();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="la-split">
      <div className="la-stack">
        <section className="la-panel">
          <div className="la-panel-head">
            <div>
              <h2>Holiday calendar</h2>
              <p>
                This is the one calendar everyone sees. Holidays are skipped when counting leave days, in attendance
                and in payroll. A holiday for one location applies only to people based there.
              </p>
            </div>
            <select className="la-input" aria-label="Year" value={year} onChange={(event) => setYear(event.target.value)}>
              {yearOptions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <Alert error={error} />
          {!holidays ? <Empty>Loading holidays…</Empty> : null}
          {holidays && holidays.length === 0 ? <Empty>No holidays in {year} yet.</Empty> : null}
          <div className="la-months">
            {groups.map(([key, items]) => (
              <section key={key}>
                <h3>{monthLabel(`${key}-01`)}</h3>
                <ul className="la-holidays">
                  {items.map((holiday) => (
                    <li key={holiday.id}>
                      <time dateTime={holiday.date}>{weekday(holiday.date)}</time>
                      <span>
                        <strong>{holiday.name}</strong>
                        <small>{holiday.locationName ?? 'All locations'}</small>
                      </span>
                      <span className="la-actions">
                        <button type="button" className="ess-btn ess-btn-ghost" onClick={() => startEdit(holiday)}>
                          Edit
                        </button>
                        <button type="button" className="ess-btn ess-btn-ghost" onClick={() => void onDelete(holiday)}>
                          Remove
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </section>
      </div>

      <div className="la-stack">
        <form className="la-panel la-form" onSubmit={(event) => void onSubmit(event)}>
          <h2>{editing ? 'Edit holiday' : 'Add a holiday'}</h2>
          <Field label="Date">
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
          </Field>
          <Field label="Name">
            <input value={name} maxLength={80} onChange={(event) => setName(event.target.value)} required />
          </Field>
          <Field label="Applies to">
            <select value={locationId} onChange={(event) => setLocationId(event.target.value)}>
              <option value="">All locations</option>
              {ctx.org.locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </select>
          </Field>
          <div className="la-actions">
            <button type="submit" className="ess-btn ess-btn-primary" disabled={busy}>
              {editing ? 'Save holiday' : 'Add holiday'}
            </button>
            {editing ? (
              <button type="button" className="ess-btn" onClick={() => startEdit(null)}>
                Cancel
              </button>
            ) : null}
          </div>
        </form>

        <form className="la-panel la-form" onSubmit={(event) => void onImport(event)}>
          <h2>Add many at once</h2>
          <p className="la-note">One per line: the date, then the name. Dates already on the calendar are skipped.</p>
          <textarea
            rows={6}
            value={bulk}
            placeholder={'2027-01-26, Republic Day\n2027-08-15, Independence Day'}
            onChange={(event) => setBulk(event.target.value)}
          />
          <div className="la-actions">
            <button type="submit" className="ess-btn ess-btn-primary" disabled={busy || !bulk.trim()}>
              Add holidays
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
