import { useState, type FormEvent } from 'react';
import { showToast } from '../../ui/toast';
import {
  createType,
  deleteType,
  updateType,
  type LeaveTypeInput,
  type LeaveTypeRow,
} from './leaveAdminApi';
import { Alert, Check, Empty, Field, LimitField, describeLimit, messageOf, type AdminContext } from './shared';

type Draft = {
  code: string;
  name: string;
  description: string;
  active: boolean;
  isPaid: boolean;
  usesBalance: boolean;
  allowHalfDay: boolean;
  pastDays: number | null;
  futureDays: number | null;
  sandwichRule: boolean;
  minNoticeDays: number;
  maxConsecutiveDays: number | null;
  requiresReason: boolean;
};

const BLANK: Draft = {
  code: '',
  name: '',
  description: '',
  active: true,
  isPaid: true,
  usesBalance: true,
  allowHalfDay: true,
  pastDays: 0,
  futureDays: null,
  sandwichRule: false,
  minNoticeDays: 0,
  maxConsecutiveDays: null,
  requiresReason: false,
};

function toDraft(type: LeaveTypeRow): Draft {
  return {
    code: type.code,
    name: type.name,
    description: type.description,
    active: type.active,
    isPaid: type.isPaid,
    usesBalance: type.usesBalance,
    allowHalfDay: type.allowHalfDay,
    pastDays: type.pastDays,
    futureDays: type.futureDays,
    sandwichRule: type.sandwichRule,
    minNoticeDays: type.minNoticeDays,
    maxConsecutiveDays: type.maxConsecutiveDays,
    requiresReason: type.requiresReason,
  };
}

export function TypesTab({ ctx }: { ctx: AdminContext }) {
  const [editing, setEditing] = useState<LeaveTypeRow | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onDelete(type: LeaveTypeRow) {
    if (!window.confirm(`Delete ${type.name}? This cannot be undone.`)) return;
    try {
      await deleteType(type.id);
      showToast('Leave type deleted.');
      await ctx.reloadTypes();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  return (
    <div className="la-stack">
      <section className="la-panel">
        <div className="la-panel-head">
          <div>
            <h2>Leave types</h2>
            <p>
              Add, rename or switch off leave types. The rules on each type decide who can apply, when, and how
              payroll treats the days. How many days people get is set in Policies.
            </p>
          </div>
          <button type="button" className="ess-btn ess-btn-primary" onClick={() => setEditing('new')}>
            Add leave type
          </button>
        </div>
        <Alert error={error} />
        {ctx.types.length === 0 ? <Empty>No leave types yet.</Empty> : null}
        {ctx.types.length > 0 ? (
          <div className="la-table-wrap">
            <table className="la-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Pay</th>
                  <th>Balance</th>
                  <th>Back dating</th>
                  <th>Future dating</th>
                  <th>Rules</th>
                  <th className="num">Requests</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {ctx.types.map((type) => (
                  <tr key={type.id} className={type.active ? undefined : 'is-muted'}>
                    <td>
                      <strong>{type.name}</strong>
                      <small>
                        {type.code}
                        {type.active ? '' : ' · Inactive'}
                      </small>
                    </td>
                    <td>{type.isPaid ? 'Paid' : 'Unpaid (loss of pay)'}</td>
                    <td>{type.usesBalance ? 'Uses balance' : 'No balance'}</td>
                    <td>{describeLimit(type.pastDays, 'Not allowed')}</td>
                    <td>{describeLimit(type.futureDays, 'Not allowed')}</td>
                    <td>
                      <small>
                        {[
                          type.allowHalfDay ? 'Half days' : 'Full days only',
                          type.sandwichRule ? 'Sandwich rule' : '',
                          type.requiresReason ? 'Reason required' : '',
                          type.minNoticeDays ? `${type.minNoticeDays} days notice` : '',
                          type.maxConsecutiveDays ? `Max ${type.maxConsecutiveDays} in a row` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                    </td>
                    <td className="num">{type.requestCount}</td>
                    <td>
                      <div className="la-actions">
                        <button type="button" className="ess-btn ess-btn-ghost" onClick={() => setEditing(type)}>
                          Edit
                        </button>
                        {type.requestCount === 0 ? (
                          <button type="button" className="ess-btn ess-btn-ghost" onClick={() => void onDelete(type)}>
                            Delete
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      {editing ? (
        <TypeForm
          key={editing === 'new' ? 'new' : editing.id}
          type={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await ctx.reloadTypes();
          }}
        />
      ) : null}
    </div>
  );
}

function TypeForm({
  type,
  onClose,
  onSaved,
}: {
  type: LeaveTypeRow | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<Draft>(type ? toDraft(type) : BLANK);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const body: LeaveTypeInput = {
      name: draft.name.trim(),
      description: draft.description.trim(),
      active: draft.active,
      isPaid: draft.isPaid,
      usesBalance: draft.usesBalance,
      allowHalfDay: draft.allowHalfDay,
      pastDays: draft.pastDays,
      futureDays: draft.futureDays,
      sandwichRule: draft.sandwichRule,
      minNoticeDays: draft.minNoticeDays,
      maxConsecutiveDays: draft.maxConsecutiveDays,
      requiresReason: draft.requiresReason,
    };
    try {
      if (type) await updateType(type.id, body);
      else await createType({ ...body, code: draft.code.trim().toUpperCase() });
      showToast(type ? 'Leave type saved.' : 'Leave type added.');
      await onSaved();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="la-panel la-form" onSubmit={(event) => void onSubmit(event)}>
      <div className="la-panel-head">
        <h2>{type ? `Edit ${type.name}` : 'New leave type'}</h2>
      </div>
      <div className="la-grid">
        <Field label="Code" hint={type ? 'The code cannot change once created.' : 'Short and unique, for example CL'}>
          <input
            value={draft.code}
            disabled={Boolean(type)}
            maxLength={12}
            onChange={(event) => set('code', event.target.value.toUpperCase())}
            required
          />
        </Field>
        <Field label="Name">
          <input value={draft.name} maxLength={80} onChange={(event) => set('name', event.target.value)} required />
        </Field>
        <Field label="Description" wide>
          <input value={draft.description} maxLength={200} onChange={(event) => set('description', event.target.value)} />
        </Field>
      </div>

      <fieldset className="la-fieldset">
        <legend>Pay and balance</legend>
        <Check label="Paid leave. Turn off for loss of pay, which payroll deducts." checked={draft.isPaid} onChange={(on) => set('isPaid', on)} />
        <Check label="Counts against a balance. Turn off for leave with no day limit." checked={draft.usesBalance} onChange={(on) => set('usesBalance', on)} />
        <Check label="Active, so people can apply for it" checked={draft.active} onChange={(on) => set('active', on)} />
      </fieldset>

      <fieldset className="la-fieldset">
        <legend>Applying</legend>
        <div className="la-grid">
          <LimitField
            label="Back dating (days)"
            value={draft.pastDays}
            offLabel="No limit"
            hint="0 means employees cannot apply for past dates."
            onChange={(value) => set('pastDays', value)}
          />
          <LimitField
            label="Future dating (days)"
            value={draft.futureDays}
            offLabel="No limit"
            hint="0 means only today or earlier."
            onChange={(value) => set('futureDays', value)}
          />
          <Field label="Minimum notice (days)">
            <input
              type="number"
              min={0}
              max={365}
              value={draft.minNoticeDays}
              onChange={(event) => set('minNoticeDays', Number(event.target.value) || 0)}
            />
          </Field>
          <LimitField
            label="Longest stretch (days)"
            value={draft.maxConsecutiveDays}
            offLabel="No limit"
            step={0.5}
            onChange={(value) => set('maxConsecutiveDays', value === 0 ? 0.5 : value)}
          />
        </div>
        <Check label="Half days allowed" checked={draft.allowHalfDay} onChange={(on) => set('allowHalfDay', on)} />
        <Check
          label="Sandwich rule. Weekends and holidays between leave days count as leave."
          checked={draft.sandwichRule}
          onChange={(on) => set('sandwichRule', on)}
        />
        <Check label="Reason is required" checked={draft.requiresReason} onChange={(on) => set('requiresReason', on)} />
      </fieldset>

      <Alert error={error} />
      <div className="la-actions">
        <button type="submit" className="ess-btn ess-btn-primary" disabled={busy}>
          {busy ? 'Saving…' : type ? 'Save leave type' : 'Add leave type'}
        </button>
        <button type="button" className="ess-btn" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}
