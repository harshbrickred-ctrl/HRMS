import { useState, type FormEvent } from 'react';
import { showToast } from '../../ui/toast';
import {
  createAssetCategory,
  fetchAllAssetCategories,
  fetchAssetDashboard,
  fetchAssetPeople,
  fetchAssetReport,
  fetchDepartmentHeads,
  rupees,
  setDepartmentHead,
  titleCase,
  updateAssetCategory,
  type AssetFieldDef,
} from '../api/assetsApi';
import { Alert, Empty, Field, Loading, messageOf, Panel, Stats, Tabs, useLoad } from '../kit';

export function AssetOverviewTab() {
  const dashboard = useLoad(() => fetchAssetDashboard());
  const data = dashboard.data;
  return (
    <div className="la-stack">
      <Alert error={dashboard.error} />
      {dashboard.loading && !data ? <Loading what="asset summary" /> : null}
      {data ? (
        <>
          <Stats
            items={[
              ['Total', data.total],
              ['Available', data.available],
              ['Allocated', data.allocated],
              ['In maintenance', data.underMaintenance],
              ['Lost', data.lost],
              ['Warranty ending', data.warrantyEnding],
              ['Pending approvals', data.pendingApprovals],
            ]}
          />
          <Panel title="Needs attention">
            <Stats
              items={[
                ['Overdue returns', data.attention.overdue],
                ['Not acknowledged', data.attention.unacknowledged],
                ['Acknowledgement late', data.attention.ackLate],
                ['Open faults', data.attention.openFaults],
                ['Warranty', data.attention.warranty],
              ]}
            />
          </Panel>
          <Panel title="By category">
            <div className="la-table-wrap">
              <table className="la-table">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Total</th>
                    <th>Available</th>
                    <th>Allocated</th>
                    <th>Maintenance</th>
                  </tr>
                </thead>
                <tbody>
                  {data.byCategory.map((row) => (
                    <tr key={row.category}>
                      <td>{row.category}</td>
                      <td>{row.total}</td>
                      <td>{row.available}</td>
                      <td>{row.allocated}</td>
                      <td>{row.underMaintenance}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
          <Panel title="By location">
            <div className="la-table-wrap">
              <table className="la-table">
                <thead>
                  <tr>
                    <th>Location</th>
                    <th>Total</th>
                    <th>In stock</th>
                    <th>Allocated</th>
                  </tr>
                </thead>
                <tbody>
                  {data.byLocation.map((row) => (
                    <tr key={row.locationId ?? row.location}>
                      <td>{row.location}</td>
                      <td>{row.total}</td>
                      <td>{row.inStock}</td>
                      <td>{row.allocated}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      ) : null}
    </div>
  );
}

export function AssetCategoriesTab() {
  const categories = useLoad(fetchAllAssetCategories);
  const [name, setName] = useState('');
  const [tagPrefix, setTagPrefix] = useState('');
  const [life, setLife] = useState('36');
  const [fields, setFields] = useState<AssetFieldDef[]>([]);
  const [failure, setFailure] = useState<string | null>(null);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    try {
      await createAssetCategory({ name, tagPrefix, fields, usefulLifeMonths: Number(life) || 36 });
      setName('');
      setTagPrefix('');
      setFields([]);
      setFailure(null);
      showToast('Category added.');
      await categories.reload();
    } catch (err) {
      setFailure(messageOf(err));
    }
  }

  async function toggle(id: string, active: boolean) {
    try {
      await updateAssetCategory(id, { active });
      await categories.reload();
    } catch (err) {
      setFailure(messageOf(err));
    }
  }

  return (
    <div className="la-split">
      <Panel title="Categories" note="Each category sets the asset tag prefix and any extra fields.">
        <Alert error={categories.error ?? failure} />
        {categories.loading && !categories.data ? <Loading what="categories" /> : null}
        <ul className="la-list">
          {(categories.data ?? []).map((category) => (
            <li key={category.id} className="la-kv">
              <strong>
                {category.name} ({category.tagPrefix})
              </strong>
              <span>
                {category.assetCount ?? 0} assets · {category.usefulLifeMonths} months life · {category.fields.length} extra fields{category.active ? '' : ' · inactive'}
              </span>
              <button type="button" className="ess-btn" onClick={() => void toggle(category.id, !category.active)}>
                {category.active ? 'Deactivate' : 'Activate'}
              </button>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Add a category">
        <form className="la-form" onSubmit={(event) => void onCreate(event)}>
          <Field label="Name">
            <input className="la-input" required value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Tag prefix" hint="For example LAP gives LAP-0001">
            <input className="la-input" required maxLength={6} value={tagPrefix} onChange={(event) => setTagPrefix(event.target.value.toUpperCase())} />
          </Field>
          <Field label="Useful life (months)">
            <input type="number" min={1} className="la-input" value={life} onChange={(event) => setLife(event.target.value)} />
          </Field>
          {fields.map((field, index) => (
            <div key={field.key} className="la-inline">
              <input className="la-input" aria-label="Field label" value={field.label} onChange={(event) => setFields(fields.map((item, at) => (at === index ? { ...item, label: event.target.value } : item)))} />
              <select className="la-input" aria-label="Field type" value={field.type} onChange={(event) => setFields(fields.map((item, at) => (at === index ? { ...item, type: event.target.value as AssetFieldDef['type'] } : item)))}>
                <option value="text">Text</option>
                <option value="number">Number</option>
                <option value="date">Date</option>
              </select>
              <button type="button" className="ess-btn ess-btn-ghost" onClick={() => setFields(fields.filter((_, at) => at !== index))}>
                Remove
              </button>
            </div>
          ))}
          <div className="la-actions">
            <button
              type="button"
              className="ess-btn ess-btn-ghost"
              onClick={() => setFields([...fields, { key: `field${fields.length + 1}_${Date.now().toString(36)}`, label: '', type: 'text', required: false }])}
            >
              Add extra field
            </button>
            <button type="submit" className="ess-btn ess-btn-primary">
              Add category
            </button>
          </div>
        </form>
      </Panel>
    </div>
  );
}

const REPORTS = [
  { id: 'stock', label: 'Stock' },
  { id: 'allocations', label: 'Allocations' },
  { id: 'employees', label: 'Employee-wise' },
  { id: 'overdue', label: 'Overdue returns' },
  { id: 'warranty', label: 'Warranty expiry' },
  { id: 'department-cost', label: 'Department cost' },
  { id: 'history', label: 'History' },
] as const;

function cellText(value: unknown, key: string) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' && /cost|value/i.test(key)) return rupees(value);
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function AssetReportsTab() {
  const [kind, setKind] = useState<(typeof REPORTS)[number]['id']>('stock');
  const report = useLoad(() => fetchAssetReport(kind, kind === 'warranty' ? { days: '90' } : {}), [kind]);
  const rows = report.data ?? [];
  const columns = rows[0] ? Object.keys(rows[0]).filter((key) => !/(^id$|Id$)/.test(key)) : [];

  function download() {
    const quote = (value: string) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
    const lines = [columns.map((column) => quote(titleCase(column))).join(',')];
    for (const row of rows) lines.push(columns.map((column) => quote(cellText(row[column], column))).join(','));
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `asset-${kind}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <Panel
      title="Asset reports"
      actions={
        <button type="button" className="ess-btn" disabled={rows.length === 0} onClick={download}>
          Download CSV
        </button>
      }
    >
      <Tabs tabs={REPORTS} value={kind} onChange={setKind} label="Asset reports" />
      <Alert error={report.error} />
      {report.loading && !report.data ? <Loading what="report" /> : null}
      {!report.loading && rows.length === 0 ? <Empty>No rows.</Empty> : null}
      {rows.length ? (
        <div className="la-table-wrap">
          <table className="la-table">
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column}>{titleCase(column.replace(/([A-Z])/g, ' $1').toLowerCase())}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>
                  {columns.map((column) => (
                    <td key={column}>{cellText(row[column], column)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Panel>
  );
}

export function AssetApproversTab() {
  const departments = useLoad(fetchDepartmentHeads);
  const people = useLoad(fetchAssetPeople);
  const [failure, setFailure] = useState<string | null>(null);

  async function onChange(id: string, headId: string) {
    try {
      await setDepartmentHead(id, headId || null);
      setFailure(null);
      showToast('Approver updated.');
      await departments.reload();
    } catch (err) {
      setFailure(messageOf(err));
    }
  }

  return (
    <Panel title="Request approvers" note="The department head approves asset requests after the employee's manager.">
      <Alert error={departments.error ?? failure} />
      {departments.loading && !departments.data ? <Loading what="departments" /> : null}
      <div className="la-table-wrap">
        <table className="la-table">
          <thead>
            <tr>
              <th>Department</th>
              <th>People</th>
              <th>Head</th>
            </tr>
          </thead>
          <tbody>
            {(departments.data ?? []).map((department) => (
              <tr key={department.id}>
                <td>{department.name}</td>
                <td>{department.employees}</td>
                <td>
                  <select className="la-input" aria-label={`Head of ${department.name}`} value={department.head?.id ?? ''} onChange={(event) => void onChange(department.id, event.target.value)}>
                    <option value="">No head</option>
                    {(people.data ?? []).filter((person) => person.active).map((person) => (
                      <option key={person.id} value={person.id}>
                        {person.employeeCode} · {person.name}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
