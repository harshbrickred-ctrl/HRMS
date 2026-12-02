import { useState, type FormEvent } from 'react';
import {
  createHrInsurance,
  deleteHrInsurance,
  updateHrInsurance,
  type HrInsurance,
  type HrInsuranceInput,
} from './hrApi';

const TYPES = ['Health', 'Life', 'Personal accident', 'Term', 'Critical illness', 'Other'] as const;
const RELATIONSHIPS = ['Self', 'Spouse', 'Father', 'Mother', 'Son', 'Daughter', 'Other'] as const;

type Draft = {
  insuranceType: string;
  name: string;
  relationship: string;
  provider: string;
  policyNo: string;
  sumAssured: string;
  issueDate: string;
  expiryDate: string;
};

const emptyDraft = (): Draft => ({
  insuranceType: 'Health',
  name: '',
  relationship: 'Self',
  provider: '',
  policyNo: '',
  sumAssured: '',
  issueDate: '',
  expiryDate: '',
});

function draftFrom(policy: HrInsurance): Draft {
  return {
    insuranceType: policy.insuranceType,
    name: policy.name,
    relationship: policy.relationship,
    provider: policy.provider,
    policyNo: policy.policyNo,
    sumAssured: String(policy.sumAssured),
    issueDate: policy.issueDate ?? '',
    expiryDate: policy.expiryDate ?? '',
  };
}

function problem(form: Draft) {
  if (!form.name.trim()) return 'Enter the name of the insurance.';
  if (!form.provider.trim()) return 'Enter the insurance provider.';
  if (!form.policyNo.trim()) return 'Enter the policy number.';
  if (!/^\d+$/.test(form.sumAssured.trim()) || Number(form.sumAssured) <= 0) {
    return 'Sum assured must be a whole number of rupees.';
  }
  if (!form.issueDate) return 'Enter the issue date.';
  if (!form.expiryDate) return 'Enter the expiry date.';
  if (form.expiryDate < form.issueDate) return 'Expiry date is before the issue date.';
  return null;
}

function payload(form: Draft): HrInsuranceInput {
  return {
    insuranceType: form.insuranceType,
    name: form.name.trim(),
    relationship: form.relationship,
    provider: form.provider.trim(),
    policyNo: form.policyNo.trim(),
    sumAssured: Number(form.sumAssured),
    issueDate: form.issueDate,
    expiryDate: form.expiryDate,
  };
}

function rupees(value: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function EmployeeInsuranceSection({
  employeeId,
  policies,
  onSaved,
}: {
  employeeId: string;
  policies: HrInsurance[];
  onSaved: (policies: HrInsurance[]) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState<Draft>(emptyDraft);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const open = adding || editingId !== null;

  function startAdd() {
    setAdding(true);
    setEditingId(null);
    setForm(emptyDraft());
    setError(null);
  }

  function startEdit(policy: HrInsurance) {
    setAdding(false);
    setEditingId(policy.id);
    setForm(draftFrom(policy));
    setError(null);
  }

  function close() {
    setAdding(false);
    setEditingId(null);
    setError(null);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const issue = problem(form);
    if (issue) {
      setError(issue);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const next = editingId
        ? await updateHrInsurance(employeeId, editingId, payload(form))
        : await createHrInsurance(employeeId, payload(form));
      onSaved(next);
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this insurance.');
    } finally {
      setSaving(false);
    }
  }

  async function onRemove() {
    if (!editingId) return;
    setSaving(true);
    setError(null);
    try {
      onSaved(await deleteHrInsurance(employeeId, editingId));
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove this insurance.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="hr-panel hr-section">
      <div className="hr-section-head">
        <h3>Insurance</h3>
        {policies.length === 0 && !open ? (
          <button type="button" className="ess-btn ess-btn-primary" onClick={startAdd}>
            Add
          </button>
        ) : null}
      </div>
      {policies.length === 0 && !open ? (
        <p className="hr-hint">No insurance policy on this employee yet.</p>
      ) : (
        <ul className="hr-insurance-list">
          {policies.map((policy) => (
            <li key={policy.id}>
              <div>
                <strong>
                  {policy.name} · {policy.relationship}
                </strong>
                <span>
                  {policy.insuranceType} · {policy.provider} · {policy.policyNo}
                </span>
                <span>
                  {rupees(policy.sumAssured)} · {policy.issueDate ?? '—'} to {policy.expiryDate ?? '—'}
                </span>
              </div>
              <button type="button" className="ess-btn" onClick={() => startEdit(policy)}>
                Edit
              </button>
            </li>
          ))}
        </ul>
      )}
      {policies.length > 0 && !open ? (
        <button type="button" className="ess-btn" onClick={startAdd}>
          Add
        </button>
      ) : null}
      {open ? (
        <form className="hr-grid hr-insurance-form" noValidate onSubmit={(event) => void onSubmit(event)}>
          <h4>{editingId ? 'Edit insurance' : 'Add insurance'}</h4>
          {error ? (
            <p className="hr-alert is-wide" role="alert">
              {error}
            </p>
          ) : null}
          <label className="ess-field">
            Insurance type
            <select
              value={form.insuranceType}
              onChange={(event) => setForm((current) => ({ ...current, insuranceType: event.target.value }))}
            >
              {TYPES.map((type) => (
                <option key={type}>{type}</option>
              ))}
            </select>
          </label>
          <label className="ess-field">
            Name of insurance
            <input
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
            />
          </label>
          <label className="ess-field">
            Relationship
            <select
              value={form.relationship}
              onChange={(event) => setForm((current) => ({ ...current, relationship: event.target.value }))}
            >
              {RELATIONSHIPS.map((relationship) => (
                <option key={relationship}>{relationship}</option>
              ))}
            </select>
          </label>
          <label className="ess-field">
            Insurance provider
            <input
              value={form.provider}
              onChange={(event) => setForm((current) => ({ ...current, provider: event.target.value }))}
            />
          </label>
          <label className="ess-field">
            Policy no
            <input
              value={form.policyNo}
              onChange={(event) => setForm((current) => ({ ...current, policyNo: event.target.value }))}
            />
          </label>
          <label className="ess-field">
            Sum assured
            <input
              inputMode="numeric"
              value={form.sumAssured}
              onChange={(event) => setForm((current) => ({ ...current, sumAssured: event.target.value }))}
            />
          </label>
          <label className="ess-field">
            Issue date
            <input
              type="date"
              value={form.issueDate}
              onChange={(event) => setForm((current) => ({ ...current, issueDate: event.target.value }))}
            />
          </label>
          <label className="ess-field">
            Expiry date
            <input
              type="date"
              value={form.expiryDate}
              onChange={(event) => setForm((current) => ({ ...current, expiryDate: event.target.value }))}
            />
          </label>
          <div className="hr-insurance-actions is-wide">
            <button type="button" className="ess-btn" onClick={close} disabled={saving}>
              Cancel
            </button>
            {editingId ? (
              <button type="button" className="ess-btn" onClick={() => void onRemove()} disabled={saving}>
                Remove
              </button>
            ) : null}
            <button type="submit" className="ess-btn ess-btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save insurance'}
            </button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
