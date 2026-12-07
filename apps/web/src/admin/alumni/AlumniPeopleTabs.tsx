import { useState, type FormEvent } from 'react';
import { showToast } from '../../ui/toast';
import {
  ACCESS_LABELS,
  createExitClosure,
  ELIGIBILITY_LABELS,
  fetchAlumniOverview,
  fetchAlumniRecord,
  fetchAlumniRecords,
  fetchExitClosures,
  revokeInvitation,
  sendInvitation,
  updateAlumniEmail,
  updateEligibility,
  type Access,
  type Eligibility,
} from '../api/alumniApi';
import { fetchHrEmployees } from '../api/workforceApi';
import { Alert, Empty, Field, formatDate, Loading, messageOf, Panel, Stats, useLoad } from '../kit';

export function AlumniOverviewTab() {
  const overview = useLoad(fetchAlumniOverview);
  const data = overview.data;
  return (
    <div className="la-stack">
      <Alert error={overview.error} />
      {overview.loading && !data ? <Loading what="alumni summary" /> : null}
      {data ? (
        <>
          <Stats items={[['Alumni', data.alumni], ['Eligible', data.eligible], ['Not eligible', data.notEligible], ['Do not contact', data.doNotContact]]} />
          <Stats items={[['Registered', data.registered], ['Invited', data.invited], ['Exit closures pending', data.pendingClosures], ['Open document requests', data.openRequests]]} />
          <Stats items={[['Upcoming events', data.upcomingEvents], ['Open jobs', data.openJobs], ['Open referrals', data.openReferrals]]} />
        </>
      ) : null}
    </div>
  );
}

export function AlumniRecordsTab() {
  const [q, setQ] = useState('');
  const [eligibility, setEligibility] = useState('');
  const [access, setAccess] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const records = useLoad(() => fetchAlumniRecords({ q, eligibility, access }), [q, eligibility, access]);
  const rows = records.data ?? [];

  return (
    <div className="la-split">
      <Panel title="Alumni">
        <div className="la-filters">
          <input type="search" className="la-input" placeholder="Search name, code, email" aria-label="Search alumni" value={q} onChange={(event) => setQ(event.target.value)} />
          <select className="la-input" aria-label="Eligibility" value={eligibility} onChange={(event) => setEligibility(event.target.value)}>
            <option value="">Any eligibility</option>
            {(Object.keys(ELIGIBILITY_LABELS) as Eligibility[]).map((key) => (
              <option key={key} value={key}>
                {ELIGIBILITY_LABELS[key]}
              </option>
            ))}
          </select>
          <select className="la-input" aria-label="Access" value={access} onChange={(event) => setAccess(event.target.value)}>
            <option value="">Any access</option>
            {(Object.keys(ACCESS_LABELS) as Access[]).map((key) => (
              <option key={key} value={key}>
                {ACCESS_LABELS[key]}
              </option>
            ))}
          </select>
        </div>
        <Alert error={records.error} />
        {records.loading && !records.data ? <Loading what="alumni" /> : null}
        {!records.loading && rows.length === 0 ? <Empty>No alumni match.</Empty> : null}
        {rows.length ? (
          <div className="la-table-wrap">
            <table className="la-table">
              <thead>
                <tr>
                  <th>Alumnus</th>
                  <th>Left</th>
                  <th>Eligibility</th>
                  <th>Access</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className={row.id === selectedId ? 'is-selected' : undefined}>
                    <td>
                      <button type="button" className="la-rowlink" onClick={() => setSelectedId(row.id)}>
                        <strong>{row.fullName}</strong>
                        <small>
                          {row.employeeCode} · {row.designation}
                        </small>
                      </button>
                    </td>
                    <td>{formatDate(row.lastWorkingDay)}</td>
                    <td>{ELIGIBILITY_LABELS[row.eligibility]}</td>
                    <td>{ACCESS_LABELS[row.access]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Panel>
      {selectedId ? (
        <AlumniDetailPanel key={selectedId} id={selectedId} onChanged={() => void records.reload()} />
      ) : (
        <Panel title="Alumni record">
          <Empty>Select someone to manage eligibility and portal access.</Empty>
        </Panel>
      )}
    </div>
  );
}

function AlumniDetailPanel({ id, onChanged }: { id: string; onChanged: () => void }) {
  const detail = useLoad(() => fetchAlumniRecord(id), [id]);
  const [email, setEmail] = useState('');
  const [reason, setReason] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const record = detail.data;

  async function run(task: () => Promise<string>) {
    try {
      const done = await task();
      await detail.reload();
      onChanged();
      setFailure(null);
      showToast(done);
    } catch (err) {
      setFailure(messageOf(err));
    }
  }

  if (!record) return detail.error ? <Alert error={detail.error} /> : <Loading what="record" />;

  return (
    <Panel title={record.fullName} note={`${record.employeeCode} · ${record.designation} · ${record.departmentName}`}>
      <Alert error={failure} />
      <Stats
        items={[
          ['Tenure', record.tenure],
          ['Last day', formatDate(record.lastWorkingDay)],
          ['Eligibility', ELIGIBILITY_LABELS[record.eligibility]],
          ['Portal access', ACCESS_LABELS[record.access]],
          ['Personal email', record.personalEmail],
        ]}
      />
      <div className="la-actions">
        <button type="button" className="ess-btn ess-btn-primary" onClick={() => void run(async () => { const sent = await sendInvitation(id); return sent.emailSent ? `Invitation sent to ${sent.email}.` : 'Invitation created. Email could not be sent.'; })}>
          Send invitation
        </button>
        <button type="button" className="ess-btn ess-btn-danger" onClick={() => void run(async () => { const result = await revokeInvitation(id); return `${result.revoked} invitation${result.revoked === 1 ? '' : 's'} revoked.`; })}>
          Revoke access
        </button>
      </div>
      <form className="la-form" onSubmit={(event) => { event.preventDefault(); void run(async () => { await updateAlumniEmail(id, email); setEmail(''); return 'Personal email updated.'; }); }}>
        <Field label="Change personal email">
          <input type="email" className="la-input" required value={email} onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <div className="la-actions">
          <button type="submit" className="ess-btn">Update email</button>
        </div>
      </form>
      <form className="la-form" onSubmit={(event) => event.preventDefault()}>
        <Field label="Reason for an eligibility change">
          <input className="la-input" value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
        <div className="la-actions">
          {(Object.keys(ELIGIBILITY_LABELS) as Eligibility[]).map((key) => (
            <button key={key} type="button" className="ess-btn" disabled={record.eligibility === key} onClick={() => void run(async () => { await updateEligibility(id, key, reason); setReason(''); return `Marked ${ELIGIBILITY_LABELS[key].toLowerCase()}.`; })}>
              {ELIGIBILITY_LABELS[key]}
            </button>
          ))}
        </div>
      </form>
      <h3>Documents</h3>
      {record.documents.length === 0 ? <Empty>No documents issued.</Empty> : null}
      <ul className="la-list">
        {record.documents.map((document) => (
          <li key={document.id} className="la-kv">
            <strong>{document.title}</strong>
            <span>
              {document.period || 'No period'} · issued {formatDate(document.issuedAt)}
              {document.revokedAt ? ' · revoked' : ''}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function ExitClosuresTab() {
  const closures = useLoad(fetchExitClosures);
  const people = useLoad(fetchHrEmployees);
  const [form, setForm] = useState({ employeeId: '', joiningDate: '', lastWorkingDay: '', personalEmail: '', fnfReference: '', notes: '' });
  const [failure, setFailure] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }));

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    try {
      await createExitClosure({ ...form, exitCompletedOn: form.lastWorkingDay });
      setForm({ employeeId: '', joiningDate: '', lastWorkingDay: '', personalEmail: '', fnfReference: '', notes: '' });
      setFailure(null);
      showToast('Exit closure recorded.');
      await closures.reload();
    } catch (err) {
      setFailure(messageOf(err));
    }
  }

  return (
    <div className="la-split">
      <Panel title="Exit closures" note="A closure turns a leaver into an alumni record.">
        <Alert error={closures.error ?? failure} />
        {closures.loading && !closures.data ? <Loading what="closures" /> : null}
        {!closures.loading && (closures.data ?? []).length === 0 ? <Empty>No exit closures yet.</Empty> : null}
        <ul className="la-list">
          {(closures.data ?? []).map((closure) => (
            <li key={closure.id} className="la-kv">
              <strong>
                {closure.employeeName} ({closure.employeeCode})
              </strong>
              <span>
                Last day {formatDate(closure.lastWorkingDay)} · {closure.fnfSettledOn ? `F&F settled ${formatDate(closure.fnfSettledOn)}` : 'F&F pending'} · {closure.alumniId ? 'Alumni record created' : 'No alumni record yet'}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Record an exit">
        <form className="la-form" onSubmit={(event) => void onCreate(event)}>
          <Field label="Employee">
            <select className="la-input" required value={form.employeeId} onChange={(event) => set('employeeId')(event.target.value)}>
              <option value="">Select</option>
              {(people.data ?? []).map((person) => (
                <option key={person.id} value={person.id}>
                  {person.employeeCode} · {person.firstName} {person.lastName}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Joined on">
            <input type="date" className="la-input" required value={form.joiningDate} onChange={(event) => set('joiningDate')(event.target.value)} />
          </Field>
          <Field label="Last working day">
            <input type="date" className="la-input" required value={form.lastWorkingDay} onChange={(event) => set('lastWorkingDay')(event.target.value)} />
          </Field>
          <Field label="Personal email">
            <input type="email" className="la-input" required value={form.personalEmail} onChange={(event) => set('personalEmail')(event.target.value)} />
          </Field>
          <Field label="F&F reference">
            <input className="la-input" value={form.fnfReference} onChange={(event) => set('fnfReference')(event.target.value)} />
          </Field>
          <Field label="Notes">
            <input className="la-input" value={form.notes} onChange={(event) => set('notes')(event.target.value)} />
          </Field>
          <div className="la-actions">
            <button type="submit" className="ess-btn ess-btn-primary">
              Record exit
            </button>
          </div>
        </form>
      </Panel>
    </div>
  );
}
