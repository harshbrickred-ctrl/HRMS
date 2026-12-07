import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { HrEmployee } from '../hrApi';
import { CommandPanel } from './CommandPanel';

const CHART_MUTED = 'var(--muted)';
const CHART_LINE = 'var(--line)';
const CHART_ACCENT = 'var(--accent)';
const CHART_FILL = 'var(--accent-fill)';
const STATUS_COLORS = ['var(--chip-ok-ink)', 'var(--chip-danger-ink)'];
const GENDER_COLORS = ['var(--accent)', 'var(--chip-info-ink)', 'var(--chip-warn-ink)'];

function monthKey(iso: string) {
  return iso.slice(0, 7);
}

function monthLabel(key: string) {
  const [year, month] = key.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleString('en-GB', { month: 'short', year: '2-digit' });
}

function daysUntilBirthday(dob: string, today: Date) {
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const next = new Date(today.getFullYear(), birth.getMonth(), birth.getDate());
  if (next < today) next.setFullYear(today.getFullYear() + 1);
  return Math.round((next.getTime() - today.getTime()) / 86_400_000);
}

export function useMasterAnalytics(employees: HrEmployee[]) {
  return useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const joinCutoff = new Date(today);
    joinCutoff.setDate(joinCutoff.getDate() - 30);

    const byMonth = new Map<string, number>();
    for (let i = 11; i >= 0; i -= 1) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      byMonth.set(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, 0);
    }
    const byDept = new Map<string, number>();
    let active = 0;
    let disabled = 0;
    const byGender = new Map<string, number>();

    for (const person of employees) {
      const join = person.dateOfJoining || person.createdAt?.slice(0, 10) || '';
      if (join) {
        const key = monthKey(join);
        if (byMonth.has(key)) byMonth.set(key, (byMonth.get(key) ?? 0) + 1);
      }
      const dept = person.departmentName?.trim() || 'Unassigned';
      byDept.set(dept, (byDept.get(dept) ?? 0) + 1);
      if (person.status === 'ACTIVE') active += 1;
      else disabled += 1;
      const gender = person.gender?.trim();
      if (gender) byGender.set(gender, (byGender.get(gender) ?? 0) + 1);
    }

    const headcountTrend = [...byMonth.entries()].map(([key, value]) => ({
      month: monthLabel(key),
      joiners: value,
    }));

    const departmentBars = [...byDept.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);

    const statusMix = [
      { name: 'Active', value: active },
      { name: 'Inactive', value: disabled },
    ].filter((item) => item.value > 0);

    const genderMix = [...byGender.entries()].map(([name, value]) => ({ name, value }));

    const newJoiners = employees
      .filter((person) => {
        const join = person.dateOfJoining || person.createdAt?.slice(0, 10);
        if (!join) return false;
        return new Date(join) >= joinCutoff;
      })
      .sort((a, b) =>
        (b.dateOfJoining || b.createdAt || '').localeCompare(a.dateOfJoining || a.createdAt || ''),
      )
      .slice(0, 6);

    const birthdays = employees
      .map((person) => {
        if (!person.dateOfBirth) return null;
        const days = daysUntilBirthday(person.dateOfBirth, today);
        if (days == null || days > 7) return null;
        return { person, days, date: person.dateOfBirth.slice(5) };
      })
      .filter((item): item is NonNullable<typeof item> => item != null)
      .sort((a, b) => a.days - b.days)
      .slice(0, 6);

    const incomplete = employees
      .filter(
        (person) =>
          !person.departmentId ||
          !person.locationId ||
          !person.designation.trim() ||
          (person.pfIncluded && !person.uanNumber.trim()) ||
          (person.esiIncluded && !person.esiNumber.trim()),
      )
      .slice(0, 6);

    return {
      headcountTrend,
      departmentBars,
      statusMix,
      genderMix,
      newJoiners,
      birthdays,
      incomplete,
    };
  }, [employees]);
}

export function MasterDataCharts({ employees }: { employees: HrEmployee[] }) {
  const data = useMasterAnalytics(employees);

  return (
    <>
      <div className="admin-ops">
        <CommandPanel title="Joiners by month" meta="Last 12 months · from join date">
          <div className="admin-chart">
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={data.headcountTrend}>
                <CartesianGrid stroke={CHART_LINE} strokeDasharray="3 3" />
                <XAxis dataKey="month" tick={{ fill: CHART_MUTED, fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: CHART_MUTED, fontSize: 11 }} width={28} />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="joiners"
                  stroke={CHART_ACCENT}
                  strokeWidth={2}
                  dot={{ r: 3, fill: CHART_FILL }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CommandPanel>

        <CommandPanel title="Headcount by department" meta="Top departments">
          <div className="admin-chart">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={data.departmentBars} layout="vertical" margin={{ left: 8, right: 8 }}>
                <CartesianGrid stroke={CHART_LINE} strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fill: CHART_MUTED, fontSize: 11 }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={90}
                  tick={{ fill: CHART_MUTED, fontSize: 11 }}
                />
                <Tooltip />
                <Bar dataKey="value" fill={CHART_FILL} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CommandPanel>
      </div>

      <div className="admin-ops">
        <CommandPanel title="Account status" meta={`${employees.length} people`}>
          {data.statusMix.length ? (
            <div className="admin-chart admin-chart-pie">
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={data.statusMix} dataKey="value" nameKey="name" innerRadius={48} outerRadius={72}>
                    {data.statusMix.map((entry, index) => (
                      <Cell key={entry.name} fill={STATUS_COLORS[index % STATUS_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <ul className="admin-chart-legend">
                {data.statusMix.map((item) => (
                  <li key={item.name}>
                    <strong>{item.value}</strong> {item.name}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="ess-muted">No status data yet.</p>
          )}
        </CommandPanel>

        <CommandPanel title="Gender mix" meta="From employee master">
          {data.genderMix.length ? (
            <div className="admin-chart admin-chart-pie">
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={data.genderMix} dataKey="value" nameKey="name" innerRadius={48} outerRadius={72}>
                    {data.genderMix.map((entry, index) => (
                      <Cell key={entry.name} fill={GENDER_COLORS[index % GENDER_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <ul className="admin-chart-legend">
                {data.genderMix.map((item) => (
                  <li key={item.name}>
                    <strong>{item.value}</strong> {item.name}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="ess-muted">No gender recorded yet — add it on create or edit.</p>
          )}
        </CommandPanel>
      </div>

      <div className="admin-ops" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <CommandPanel
          title="New joiners"
          meta="Last 30 days"
          actions={
            <Link to="/hr/employees" className="ess-btn ess-btn-ghost">
              Add
            </Link>
          }
        >
          {data.newJoiners.length ? (
            <ul className="admin-feed">
              {data.newJoiners.map((person) => (
                <li key={person.id} className="admin-feed-item">
                  <p className="admin-feed-title">
                    {person.firstName} {person.lastName}
                  </p>
                  <p className="admin-feed-time">{person.employeeCode}</p>
                  <p className="admin-feed-detail">
                    {person.dateOfJoining || person.createdAt?.slice(0, 10)} ·{' '}
                    {person.departmentName || 'Unassigned'}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ess-muted">No joiners in the last month.</p>
          )}
        </CommandPanel>

        <CommandPanel title="Upcoming birthdays" meta="Next 7 days">
          {data.birthdays.length ? (
            <ul className="admin-feed">
              {data.birthdays.map(({ person, days }) => (
                <li key={person.id} className="admin-feed-item">
                  <p className="admin-feed-title">
                    {person.firstName} {person.lastName}
                  </p>
                  <p className="admin-feed-time">{days === 0 ? 'Today' : `${days}d`}</p>
                  <p className="admin-feed-detail">{person.dateOfBirth}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ess-muted">No birthdays this week (or DOB not set).</p>
          )}
        </CommandPanel>

        <CommandPanel title="Incomplete profiles" meta="Placement or statutory gaps">
          {data.incomplete.length ? (
            <ul className="admin-feed">
              {data.incomplete.map((person) => (
                <li key={person.id} className="admin-feed-item">
                  <p className="admin-feed-title">
                    {person.firstName} {person.lastName}
                  </p>
                  <p className="admin-feed-time">{person.employeeCode}</p>
                  <p className="admin-feed-detail">{person.email}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ess-muted">All listed profiles look complete.</p>
          )}
        </CommandPanel>
      </div>
    </>
  );
}
