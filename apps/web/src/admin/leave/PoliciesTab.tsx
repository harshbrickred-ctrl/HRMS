import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { showToast } from '../../ui/toast';
import {
  createPolicy,
  deletePolicy,
  fetchPolicies,
  savePolicyRules,
  updatePolicy,
  type AccrualMode,
  type LeavePolicyRow,
  type PolicyInput,
  type PolicyRule,
} from './leaveAdminApi';
import { Alert, Check, Empty, Field, formatDays, messageOf, type AdminContext } from './shared';

type FilterKey = 'gradeId' | 'levelId' | 'employmentTypeId' | 'locationId' | 'departmentId';

const FILTERS: Array<{ key: FilterKey; label: string; list: 'grades' | 'levels' | 'employmentTypes' | 'locations' | 'departments' }> = [
  { key: 'departmentId', label: 'Department', list: 'departments' },
  { key: 'locationId', label: 'Location', list: 'locations' },
  { key: 'gradeId', label: 'Grade', list: 'grades' },
  { key: 'levelId', label: 'Level', list: 'levels' },
  { key: 'employmentTypeId', label: 'Employment type', list: 'employmentTypes' },
];

const ACCRUAL_LABELS: Record<AccrualMode, string> = {
  UPFRONT: 'All at the start of the year',
  MONTHLY: 'A little every month',
  QUARTERLY: 'Every quarter',
};

export function PoliciesTab({ ctx }: { ctx: AdminContext }) {
  const [policies, setPolicies] = useState<LeavePolicyRow[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const rows = await fetchPolicies();
      setPolicies(rows);
      setSelectedId((current) => current ?? rows[0]?.id ?? null);
      setError(null);
    } catch (err) {
      setError(messageOf(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const nameOf = useCallback(
    (policy: LeavePolicyRow) => {
      const parts = FILTERS.map((filter) => {
        const id = policy[filter.key];
        if (!id) return null;
        return ctx.org[filter.list].find((item) => item.id === id)?.name ?? 'Removed';
      }).filter(Boolean);
      return parts.length ? parts.join(' · ') : policy.isDefault ? 'Everyone else' : 'No filters';
    },
    [ctx.org],
  );

  const selected = policies?.find((policy) => policy.id === selectedId) ?? null;

  return (
    <div className="la-split">
      <aside className="la-panel la-rail">
        <div className="la-panel-head">
          <h2>Policies</h2>
          <button type="button" className="ess-btn ess-btn-primary" onClick={() => setSelectedId('new')}>
            New
          </button>
        </div>
        <p className="la-note">
          A policy says how many days of each leave type someone gets. The most specific matching policy wins, and
          the default covers everyone else.
        </p>
        <Alert error={error} />
        {!policies ? <Empty>Loading…</Empty> : null}
        <ul className="la-list">
          {policies?.map((policy) => (
            <li key={policy.id}>
              <button
                type="button"
                className={selectedId === policy.id ? 'is-selected' : undefined}
                onClick={() => setSelectedId(policy.id)}
              >
                <strong>
                  {policy.name}
                  {policy.isDefault ? ' (default)' : ''}
                </strong>
                <small>
                  {nameOf(policy)} · {policy.employees} {policy.employees === 1 ? 'person' : 'people'}
                  {policy.active ? '' : ' · Inactive'}
                </small>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <div className="la-stack">
        {selectedId === 'new' ? (
          <PolicyDetails
            key="new"
            ctx={ctx}
            policy={null}
            onSaved={async (id) => {
              await load();
              setSelectedId(id);
            }}
            onDeleted={async () => undefined}
          />
        ) : selected ? (
          <>
            <PolicyDetails
              key={`details-${selected.id}`}
              ctx={ctx}
              policy={selected}
              onSaved={async () => {
                await load();
              }}
              onDeleted={async () => {
                setSelectedId(null);
                await load();
                setSelectedId(null);
              }}
            />
            <RulesEditor key={`rules-${selected.id}`} ctx={ctx} policy={selected} onSaved={load} />
          </>
        ) : policies ? (
          <section className="la-panel">
            <Empty>Choose a policy, or add a new one.</Empty>
          </section>
        ) : null}
      </div>
    </div>
  );
}

function PolicyDetails({
  ctx,
  policy,
  onSaved,
  onDeleted,
}: {
  ctx: AdminContext;
  policy: LeavePolicyRow | null;
  onSaved: (id: string) => Promise<void>;
  onDeleted: () => Promise<void>;
}) {
  const [name, setName] = useState(policy?.name ?? '');
  const [description, setDescription] = useState(policy?.description ?? '');
  const [active, setActive] = useState(policy?.active ?? true);
  const [filters, setFilters] = useState<Record<FilterKey, string>>({
    gradeId: policy?.gradeId ?? '',
    levelId: policy?.levelId ?? '',
    employmentTypeId: policy?.employmentTypeId ?? '',
    locationId: policy?.locationId ?? '',
    departmentId: policy?.departmentId ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isDefault = Boolean(policy?.isDefault);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const body: PolicyInput = {
      name: name.trim(),
      description: description.trim(),
      active,
      ...(isDefault
        ? {}
        : {
            gradeId: filters.gradeId || null,
            levelId: filters.levelId || null,
            employmentTypeId: filters.employmentTypeId || null,
            locationId: filters.locationId || null,
            departmentId: filters.departmentId || null,
          }),
    };
    try {
      const saved = policy ? await updatePolicy(policy.id, body) : await createPolicy(body);
      showToast(policy ? 'Policy saved.' : 'Policy added. Now choose its leave days below.');
      await onSaved(saved.id);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!policy) return;
    if (!window.confirm(`Delete ${policy.name}? People it covered fall back to the next matching policy.`)) return;
    setBusy(true);
    try {
      await deletePolicy(policy.id);
      showToast('Policy deleted.');
      await onDeleted();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <form className="la-panel la-form" onSubmit={(event) => void onSubmit(event)}>
      <div className="la-panel-head">
        <h2>{policy ? policy.name : 'New policy'}</h2>
        {policy ? (
          <span className="la-pill">
            {policy.employees} {policy.employees === 1 ? 'person' : 'people'} covered
          </span>
        ) : null}
      </div>
      <div className="la-grid">
        <Field label="Name">
          <input value={name} maxLength={80} onChange={(event) => setName(event.target.value)} required />
        </Field>
        <Field label="Description">
          <input value={description} maxLength={200} onChange={(event) => setDescription(event.target.value)} />
        </Field>
      </div>
      {isDefault ? (
        <p className="la-note">This is the default policy. It covers everyone who does not match a more specific policy.</p>
      ) : (
        <fieldset className="la-fieldset">
          <legend>Who it covers</legend>
          <p className="la-note">Choose at least one. Someone must match every filter you set.</p>
          <div className="la-grid">
            {FILTERS.map((filter) => (
              <Field key={filter.key} label={filter.label}>
                <select
                  value={filters[filter.key]}
                  onChange={(event) => setFilters((current) => ({ ...current, [filter.key]: event.target.value }))}
                >
                  <option value="">Any</option>
                  {ctx.org[filter.list].map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </Field>
            ))}
          </div>
        </fieldset>
      )}
      <Check label="Active" checked={active} onChange={setActive} disabled={isDefault} />
      <Alert error={error} />
      <div className="la-actions">
        <button type="submit" className="ess-btn ess-btn-primary" disabled={busy}>
          {busy ? 'Saving…' : policy ? 'Save policy' : 'Add policy'}
        </button>
        {policy && !policy.isDefault ? (
          <button type="button" className="ess-btn ess-btn-danger" disabled={busy} onClick={() => void onDelete()}>
            Delete policy
          </button>
        ) : null}
      </div>
    </form>
  );
}

function RulesEditor({
  ctx,
  policy,
  onSaved,
}: {
  ctx: AdminContext;
  policy: LeavePolicyRow;
  onSaved: () => Promise<void>;
}) {
  const types = useMemo(() => ctx.types.filter((type) => type.usesBalance && (type.active || policy.rules.some((rule) => rule.leaveTypeId === type.id))), [ctx.types, policy.rules]);
  const [rules, setRules] = useState<Record<string, PolicyRule | undefined>>(() =>
    Object.fromEntries(policy.rules.map((rule) => [rule.leaveTypeId, rule])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update(typeId: string, patch: Partial<PolicyRule>) {
    setRules((current) => {
      const existing = current[typeId];
      if (!existing) return current;
      return { ...current, [typeId]: { ...existing, ...patch } };
    });
  }

  function toggle(typeId: string, on: boolean) {
    setRules((current) => ({
      ...current,
      [typeId]: on
        ? { leaveTypeId: typeId, annualDays: 0, accrual: 'UPFRONT', prorateJoiners: true, carryForwardCap: 0, maxBalance: null }
        : undefined,
    }));
  }

  async function onSave() {
    setBusy(true);
    setError(null);
    try {
      await savePolicyRules(
        policy.id,
        Object.values(rules).filter((rule): rule is PolicyRule => Boolean(rule)),
      );
      showToast('Leave days saved. Balances were updated for the people covered.');
      await onSaved();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="la-panel">
      <div className="la-panel-head">
        <div>
          <h2>Leave days in this policy</h2>
          <p>
            Credits are added by the system and never doubled. Raising a number adds only the difference. Lowering
            it does not take days back; use an adjustment for that.
          </p>
        </div>
      </div>
      {types.length === 0 ? <Empty>Add a leave type that uses a balance first.</Empty> : null}
      <div className="la-rules">
        {types.map((type) => {
          const rule = rules[type.id];
          return (
            <article key={type.id} className={rule ? 'la-rule is-on' : 'la-rule'}>
              <header>
                <Check label={`${type.name} (${type.code})`} checked={Boolean(rule)} onChange={(on) => toggle(type.id, on)} />
                {!type.active ? <span className="la-pill">Inactive</span> : null}
              </header>
              {rule ? (
                <div className="la-grid">
                  <Field label="Days per year">
                    <input
                      type="number"
                      min={0}
                      max={366}
                      step={0.5}
                      value={rule.annualDays}
                      onChange={(event) => update(type.id, { annualDays: Number(event.target.value) || 0 })}
                    />
                  </Field>
                  <Field label="Credited">
                    <select value={rule.accrual} onChange={(event) => update(type.id, { accrual: event.target.value as AccrualMode })}>
                      {(Object.keys(ACCRUAL_LABELS) as AccrualMode[]).map((mode) => (
                        <option key={mode} value={mode}>
                          {ACCRUAL_LABELS[mode]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <CapField
                    label="Carry forward at year end"
                    value={rule.carryForwardCap}
                    offLabel="Carry everything"
                    hint="Days above this lapse. 0 means nothing carries forward."
                    startAt={0}
                    onChange={(value) => update(type.id, { carryForwardCap: value })}
                  />
                  <CapField
                    label="Highest balance"
                    value={rule.maxBalance}
                    offLabel="No ceiling"
                    hint="Credits stop once the balance reaches this."
                    startAt={Math.max(rule.annualDays, 1)}
                    onChange={(value) => update(type.id, { maxBalance: value })}
                  />
                  <Check
                    label="Prorate for people who join mid-year"
                    checked={rule.prorateJoiners}
                    onChange={(on) => update(type.id, { prorateJoiners: on })}
                  />
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
      <Alert error={error} />
      <div className="la-actions">
        <button type="button" className="ess-btn ess-btn-primary" disabled={busy} onClick={() => void onSave()}>
          {busy ? 'Saving…' : 'Save leave days'}
        </button>
        <span className="la-note">
          {Object.values(rules).filter(Boolean).length} of {types.length} leave types included ·{' '}
          {formatDays(Object.values(rules).reduce((sum, rule) => sum + (rule?.annualDays ?? 0), 0))} days a year in total
        </span>
      </div>
    </section>
  );
}

function CapField({
  label,
  value,
  offLabel,
  hint,
  startAt,
  onChange,
}: {
  label: string;
  value: number | null;
  offLabel: string;
  hint: string;
  /** What the number becomes when "no limit" is switched off. */
  startAt: number;
  onChange: (value: number | null) => void;
}) {
  const open = value === null;
  return (
    <div className="la-field">
      <span>{label}</span>
      <div className="la-inline">
        <input
          type="number"
          min={0}
          step={0.5}
          aria-label={label}
          disabled={open}
          value={open ? '' : value}
          onChange={(event) => onChange(Number(event.target.value) || 0)}
        />
        <Check label={offLabel} checked={open} onChange={(on) => onChange(on ? null : startAt)} />
      </div>
      <small>{hint}</small>
    </div>
  );
}
