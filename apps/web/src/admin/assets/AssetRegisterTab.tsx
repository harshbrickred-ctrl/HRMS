import { useState, type FormEvent } from 'react';
import { StatusChip } from '../../ess/components/StatusChip';
import { showToast } from '../../ui/toast';
import {
  ASSET_STATUS_LABELS,
  changeAssetStatus,
  createAsset,
  fetchAsset,
  fetchAssetCategories,
  fetchAssetHistory,
  fetchAssetLocations,
  fetchAssetPeople,
  fetchAssets,
  openRepair,
  shortDate,
  todayIso,
  transferAsset,
  type AssetCategory,
  type AssetStatus,
} from '../api/assetsApi';
import { Alert, Empty, Field, Loading, messageOf, Panel, Stats, useLoad } from '../kit';

const STATUSES = Object.keys(ASSET_STATUS_LABELS) as AssetStatus[];

export function AssetRegisterTab() {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const categories = useLoad(fetchAssetCategories);
  const assets = useLoad(() => fetchAssets({ q, status, categoryId }), [q, status, categoryId]);
  const rows = assets.data ?? [];

  return (
    <div className="la-split">
      <Panel
        title="Asset register"
        actions={
          <button type="button" className="ess-btn ess-btn-primary" onClick={() => { setCreating(true); setSelectedId(null); }}>
            Add asset
          </button>
        }
      >
        <div className="la-filters">
          <input type="search" className="la-input" placeholder="Search tag, name, serial" aria-label="Search assets" value={q} onChange={(event) => setQ(event.target.value)} />
          <select className="la-input" aria-label="Status" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            {STATUSES.map((item) => (
              <option key={item} value={item}>
                {ASSET_STATUS_LABELS[item]}
              </option>
            ))}
          </select>
          <select className="la-input" aria-label="Category" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            <option value="">All categories</option>
            {(categories.data ?? []).map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
        <Alert error={assets.error} />
        {assets.loading && !assets.data ? <Loading what="assets" /> : null}
        {!assets.loading && rows.length === 0 ? <Empty>No assets match.</Empty> : null}
        {rows.length ? (
          <div className="la-table-wrap">
            <table className="la-table">
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Held by</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((asset) => (
                  <tr key={asset.id} className={asset.id === selectedId ? 'is-selected' : undefined}>
                    <td>
                      <button type="button" className="la-rowlink" onClick={() => { setSelectedId(asset.id); setCreating(false); }}>
                        <strong>{asset.assetTag}</strong>
                        <small>{asset.name}</small>
                      </button>
                    </td>
                    <td>{asset.category.name}</td>
                    <td>
                      <StatusChip status={ASSET_STATUS_LABELS[asset.status]} />
                    </td>
                    <td>{asset.current ? asset.current.name : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Panel>
      {creating ? (
        <NewAsset categories={categories.data ?? []} onDone={() => { setCreating(false); void assets.reload(); }} />
      ) : selectedId ? (
        <AssetDetailPanel key={selectedId} id={selectedId} onChanged={() => void assets.reload()} />
      ) : (
        <Panel title="Asset detail">
          <Empty>Select an asset, or add a new one.</Empty>
        </Panel>
      )}
    </div>
  );
}

function NewAsset({ categories, onDone }: { categories: AssetCategory[]; onDone: () => void }) {
  const locations = useLoad(fetchAssetLocations);
  const [form, setForm] = useState({ categoryId: '', name: '', make: '', model: '', serialNo: '', purchasedOn: '', vendor: '', owner: '', cost: '', warrantyExpiry: '', locationId: '', description: '' });
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const category = categories.find((item) => item.id === form.categoryId);
  const set = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      const created = await createAsset({
        categoryId: form.categoryId,
        name: form.name,
        make: form.make,
        model: form.model,
        serialNo: form.serialNo || '',
        purchasedOn: form.purchasedOn || null,
        vendor: form.vendor,
        owner: form.owner,
        cost: form.cost === '' ? null : Number(form.cost),
        warrantyExpiry: form.warrantyExpiry || null,
        locationId: form.locationId || null,
        description: form.description,
        customFields: custom,
      });
      showToast(`Added ${created.assetTag}.`);
      onDone();
    } catch (err) {
      setFailure(messageOf(err));
    }
  }

  return (
    <Panel title="Add asset">
      <form className="la-form" onSubmit={(event) => void submit(event)}>
        <div className="la-grid">
          <Field label="Category">
            <select className="la-input" required value={form.categoryId} onChange={(event) => set('categoryId')(event.target.value)}>
              <option value="">Select</option>
              {categories.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Name">
            <input className="la-input" required value={form.name} onChange={(event) => set('name')(event.target.value)} />
          </Field>
          <Field label="Make">
            <input className="la-input" value={form.make} onChange={(event) => set('make')(event.target.value)} />
          </Field>
          <Field label="Model">
            <input className="la-input" value={form.model} onChange={(event) => set('model')(event.target.value)} />
          </Field>
          <Field label="Serial number">
            <input className="la-input" value={form.serialNo} onChange={(event) => set('serialNo')(event.target.value)} />
          </Field>
          <Field label="Purchased on">
            <input type="date" className="la-input" value={form.purchasedOn} onChange={(event) => set('purchasedOn')(event.target.value)} />
          </Field>
          <Field label="Vendor">
            <input className="la-input" value={form.vendor} onChange={(event) => set('vendor')(event.target.value)} />
          </Field>
          <Field label="Owner entity">
            <input className="la-input" value={form.owner} onChange={(event) => set('owner')(event.target.value)} />
          </Field>
          <Field label="Cost">
            <input type="number" min={0} className="la-input" value={form.cost} onChange={(event) => set('cost')(event.target.value)} />
          </Field>
          <Field label="Warranty ends">
            <input type="date" className="la-input" value={form.warrantyExpiry} onChange={(event) => set('warrantyExpiry')(event.target.value)} />
          </Field>
          <Field label="Location">
            <select className="la-input" value={form.locationId} onChange={(event) => set('locationId')(event.target.value)}>
              <option value="">None</option>
              {(locations.data ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
          {(category?.fields ?? []).map((definition) => (
            <Field key={definition.key} label={`${definition.label}${definition.required ? ' *' : ''}`}>
              <input
                className="la-input"
                type={definition.type === 'number' ? 'number' : definition.type === 'date' ? 'date' : 'text'}
                required={definition.required}
                value={custom[definition.key] ?? ''}
                onChange={(event) => setCustom({ ...custom, [definition.key]: event.target.value })}
              />
            </Field>
          ))}
        </div>
        <Field label="Description" wide>
          <textarea className="la-input" value={form.description} onChange={(event) => set('description')(event.target.value)} />
        </Field>
        <Alert error={failure} />
        <div className="la-actions">
          <button type="button" className="ess-btn ess-btn-ghost" onClick={onDone}>
            Cancel
          </button>
          <button type="submit" className="ess-btn ess-btn-primary">
            Add asset
          </button>
        </div>
      </form>
    </Panel>
  );
}

function AssetDetailPanel({ id, onChanged }: { id: string; onChanged: () => void }) {
  const detail = useLoad(() => fetchAsset(id), [id]);
  const history = useLoad(() => fetchAssetHistory(id), [id]);
  const people = useLoad(fetchAssetPeople);
  const [failure, setFailure] = useState<string | null>(null);
  const [nextStatus, setNextStatus] = useState('');
  const [reason, setReason] = useState('');
  const [toEmployeeId, setToEmployeeId] = useState('');
  const [issue, setIssue] = useState('');
  const [vendor, setVendor] = useState('');
  const asset = detail.data;

  async function run(task: () => Promise<string>) {
    try {
      const done = await task();
      await Promise.all([detail.reload(), history.reload()]);
      onChanged();
      setFailure(null);
      setReason('');
      showToast(done);
    } catch (err) {
      setFailure(messageOf(err));
    }
  }

  if (!asset) return detail.error ? <Alert error={detail.error} /> : <Loading what="asset" />;

  return (
    <Panel title={`${asset.assetTag} · ${asset.name}`} note={`${asset.category.name}${asset.location ? ` · ${asset.location.name}` : ''}`}>
      <Alert error={failure} />
      <Stats
        items={[
          ['Status', ASSET_STATUS_LABELS[asset.status]],
          ['Serial', asset.serialNo ?? '-'],
          ['Make and model', [asset.make, asset.model].filter(Boolean).join(' ') || '-'],
          ['Vendor', asset.vendor || '-'],
          ['Purchased', asset.purchasedOn ? shortDate(asset.purchasedOn) : '-'],
          ['Warranty ends', asset.warrantyExpiry ? shortDate(asset.warrantyExpiry) : '-'],
          ['Held by', asset.current ? `${asset.current.name} (${asset.current.employeeCode})` : '-'],
          ['Book value', asset.bookValue === null ? '-' : String(Math.round(asset.bookValue))],
        ]}
      />
      {asset.nextStatuses.length ? (
        <form className="la-form" onSubmit={(event) => { event.preventDefault(); void run(async () => { await changeAssetStatus(id, nextStatus as AssetStatus, reason); return 'Status changed.'; }); }}>
          <h3>Change status</h3>
          <div className="la-grid">
            <Field label="New status">
              <select className="la-input" required value={nextStatus} onChange={(event) => setNextStatus(event.target.value)}>
                <option value="">Select</option>
                {asset.nextStatuses.map((item) => (
                  <option key={item} value={item}>
                    {ASSET_STATUS_LABELS[item]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Reason">
              <input className="la-input" required value={reason} onChange={(event) => setReason(event.target.value)} />
            </Field>
          </div>
          <div className="la-actions">
            <button type="submit" className="ess-btn">Change status</button>
          </div>
        </form>
      ) : null}
      {asset.status === 'allocated' ? (
        <form className="la-form" onSubmit={(event) => { event.preventDefault(); void run(async () => { await transferAsset(id, { toEmployeeId, transferredOn: todayIso(), reason }); return 'Handover started. The new holder must acknowledge.'; }); }}>
          <h3>Transfer to another employee</h3>
          <div className="la-grid">
            <Field label="New holder">
              <select className="la-input" required value={toEmployeeId} onChange={(event) => setToEmployeeId(event.target.value)}>
                <option value="">Select</option>
                {(people.data ?? []).filter((person) => person.active && person.id !== asset.current?.employeeId).map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.employeeCode} · {person.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Reason">
              <input className="la-input" required value={reason} onChange={(event) => setReason(event.target.value)} />
            </Field>
          </div>
          <div className="la-actions">
            <button type="submit" className="ess-btn">Transfer</button>
          </div>
        </form>
      ) : null}
      {asset.status === 'in_stock' || asset.status === 'allocated' ? (
        <form className="la-form" onSubmit={(event) => { event.preventDefault(); void run(async () => { await openRepair(id, { issue, vendor, vendorContact: '', startedOn: todayIso() }); setIssue(''); setVendor(''); return 'Sent to maintenance.'; }); }}>
          <h3>Send to maintenance</h3>
          <div className="la-grid">
            <Field label="Issue">
              <input className="la-input" required value={issue} onChange={(event) => setIssue(event.target.value)} />
            </Field>
            <Field label="Vendor">
              <input className="la-input" required value={vendor} onChange={(event) => setVendor(event.target.value)} />
            </Field>
          </div>
          <div className="la-actions">
            <button type="submit" className="ess-btn">Open repair</button>
          </div>
        </form>
      ) : null}
      <h3>History</h3>
      <ul className="la-list">
        {(history.data ?? []).map((event, index) => (
          <li key={`${event.at}-${index}`} className="la-kv">
            <strong>{event.title}</strong>
            <span>{[shortDate(event.at), event.by, event.detail].filter(Boolean).join(' · ')}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
