import { useState, type FormEvent } from 'react';
import { StatusChip } from '../../ess/components/StatusChip';
import { showToast } from '../../ui/toast';
import {
  allocateAsset,
  assetMessage,
  completeRepair,
  decideAssetRequest,
  fetchAssetPeople,
  fetchAssetRequests,
  fetchAssetTickets,
  fetchAssets,
  fetchEmployeeAllocations,
  fetchMaintenanceOverview,
  fetchRepairs,
  fulfilAssetRequest,
  ISSUE_CONDITIONS,
  REPAIR_STAGES,
  REQUEST_STATUS_LABELS,
  requestChip,
  RETURN_CONDITIONS,
  returnAsset,
  setRepairStage,
  shortDate,
  titleCase,
  todayIso,
  updateAssetTicket,
  type RepairStage,
  type ReturnCondition,
} from '../api/assetsApi';
import { Alert, Empty, Field, Loading, Panel, Stats, useLoad } from '../kit';

/** Runs an action, reloads, and keeps the error local to the tab. */
function useAction(reload: () => Promise<void>) {
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function run(task: () => Promise<string>) {
    setBusy(true);
    try {
      const done = await task();
      await reload();
      setFailure(null);
      showToast(done);
    } catch (err) {
      setFailure(assetMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return { failure, busy, run };
}

export function IssueReturnTab() {
  const people = useLoad(fetchAssetPeople);
  const stock = useLoad(() => fetchAssets({ status: 'in_stock' }));
  const [employeeId, setEmployeeId] = useState('');
  const held = useLoad(() => (employeeId ? fetchEmployeeAllocations(employeeId) : Promise.resolve(null)), [employeeId]);
  const [assetId, setAssetId] = useState('');
  const [condition, setCondition] = useState('good');
  const [accessories, setAccessories] = useState('');
  const [notes, setNotes] = useState('');
  const [returning, setReturning] = useState<string | null>(null);
  const [returnCondition, setReturnCondition] = useState<ReturnCondition>('good');
  const [damageNotes, setDamageNotes] = useState('');
  const { failure, busy, run } = useAction(async () => {
    await Promise.all([held.reload(), stock.reload()]);
  });

  function onIssue(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      await allocateAsset(assetId, { employeeId, issuedOn: todayIso(), condition, accessories, notes });
      setAssetId('');
      setAccessories('');
      setNotes('');
      return 'Asset issued. The employee has to acknowledge it.';
    });
  }

  return (
    <div className="la-stack">
      <Panel title="Employee" note="Pick a person to see what they hold, issue an asset, or take one back.">
        <select className="la-input" aria-label="Employee" value={employeeId} onChange={(event) => setEmployeeId(event.target.value)}>
          <option value="">Select an employee</option>
          {(people.data ?? []).filter((person) => person.active).map((person) => (
            <option key={person.id} value={person.id}>
              {person.employeeCode} · {person.name}
            </option>
          ))}
        </select>
      </Panel>
      <Alert error={failure ?? held.error} />
      {employeeId ? (
        <div className="la-split">
          <Panel title="Holding now">
            {held.loading && !held.data ? <Loading what="assets" /> : null}
            {held.data && held.data.current.length === 0 ? <Empty>Nothing is issued to this person.</Empty> : null}
            <ul className="la-list">
              {(held.data?.current ?? []).map((allocation) => (
                <li key={allocation.id} className="la-kv">
                  <strong>
                    {allocation.asset.assetTag} · {allocation.asset.name}
                  </strong>
                  <span>
                    Issued {shortDate(allocation.assignedOn)} · {titleCase(allocation.ackStatus)}
                  </span>
                  {returning === allocation.id ? (
                    <form
                      className="la-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void run(async () => {
                          await returnAsset(allocation.asset.id, { returnedOn: todayIso(), condition: returnCondition, damageNotes, inspectionNotes: '' }, []);
                          setReturning(null);
                          setDamageNotes('');
                          return 'Asset returned.';
                        });
                      }}
                    >
                      <Field label="Condition">
                        <select className="la-input" value={returnCondition} onChange={(event) => setReturnCondition(event.target.value as ReturnCondition)}>
                          {RETURN_CONDITIONS.map((item) => (
                            <option key={item.value} value={item.value}>
                              {item.label} (goes to {item.goesTo})
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Notes">
                        <input className="la-input" required={returnCondition !== 'good'} value={damageNotes} onChange={(event) => setDamageNotes(event.target.value)} />
                      </Field>
                      <div className="la-actions">
                        <button type="button" className="ess-btn ess-btn-ghost" onClick={() => setReturning(null)}>Cancel</button>
                        <button type="submit" className="ess-btn ess-btn-primary" disabled={busy}>Confirm return</button>
                      </div>
                    </form>
                  ) : (
                    <button type="button" className="ess-btn" onClick={() => setReturning(allocation.id)}>
                      Take back
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {held.data?.past.length ? (
              <details>
                <summary>Past ({held.data.past.length})</summary>
                <ul className="la-list">
                  {held.data.past.map((allocation) => (
                    <li key={allocation.id} className="la-kv">
                      <strong>
                        {allocation.asset.assetTag} · {allocation.asset.name}
                      </strong>
                      <span>
                        {shortDate(allocation.assignedOn)} to {allocation.returnedOn ? shortDate(allocation.returnedOn) : '-'}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </Panel>
          <Panel title="Issue an asset">
            <form className="la-form" onSubmit={onIssue}>
              <Field label="Asset in stock">
                <select className="la-input" required value={assetId} onChange={(event) => setAssetId(event.target.value)}>
                  <option value="">Select</option>
                  {(stock.data ?? []).map((asset) => (
                    <option key={asset.id} value={asset.id}>
                      {asset.assetTag} · {asset.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Condition">
                <select className="la-input" value={condition} onChange={(event) => setCondition(event.target.value)}>
                  {ISSUE_CONDITIONS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Accessories">
                <input className="la-input" value={accessories} onChange={(event) => setAccessories(event.target.value)} />
              </Field>
              <Field label="Notes">
                <input className="la-input" value={notes} onChange={(event) => setNotes(event.target.value)} />
              </Field>
              <div className="la-actions">
                <button type="submit" className="ess-btn ess-btn-primary" disabled={busy || !assetId}>
                  Issue asset
                </button>
              </div>
            </form>
          </Panel>
        </div>
      ) : null}
    </div>
  );
}

export function RequestsTab() {
  const requests = useLoad(() => fetchAssetRequests());
  const stock = useLoad(() => fetchAssets({ status: 'in_stock' }));
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const { failure, busy, run } = useAction(async () => {
    await Promise.all([requests.reload(), stock.reload()]);
  });
  const rows = requests.data ?? [];

  return (
    <Panel title="Asset requests" note="Approve or decline requests, then issue an asset from stock.">
      <Alert error={failure ?? requests.error} />
      {requests.loading && !requests.data ? <Loading what="requests" /> : null}
      {!requests.loading && rows.length === 0 ? <Empty>No requests.</Empty> : null}
      <ul className="la-list">
        {rows.map((request) => {
          const options = (stock.data ?? []).filter((asset) => asset.category.id === request.category.id);
          return (
            <li key={request.id} className="la-kv">
              <strong>
                {request.reference} · {request.employee.name} wants {request.category.name}
              </strong>
              <span>
                <StatusChip status={requestChip(request.status)} /> {REQUEST_STATUS_LABELS[request.status]} · {shortDate(request.createdAt)} · {request.stock.total} in stock
              </span>
              {request.reason ? <small>{request.reason}</small> : null}
              {request.status === 'pending_manager' || request.status === 'pending_head' ? (
                <div className="la-actions">
                  <button type="button" className="ess-btn ess-btn-danger" disabled={busy} onClick={() => void run(async () => { await decideAssetRequest(request.id, false, 'Declined by admin'); return 'Request declined.'; })}>
                    Decline
                  </button>
                  <button type="button" className="ess-btn" disabled={busy} onClick={() => void run(async () => { await decideAssetRequest(request.id, true); return 'Request approved.'; })}>
                    Approve
                  </button>
                </div>
              ) : null}
              {request.status === 'approved' ? (
                <div className="la-actions">
                  <select className="la-input" aria-label={`Asset for ${request.reference}`} value={chosen[request.id] ?? ''} onChange={(event) => setChosen({ ...chosen, [request.id]: event.target.value })}>
                    <option value="">{options.length ? 'Choose an asset' : 'None in stock'}</option>
                    {options.map((asset) => (
                      <option key={asset.id} value={asset.id}>
                        {asset.assetTag} · {asset.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="ess-btn ess-btn-primary"
                    disabled={busy || !chosen[request.id]}
                    onClick={() => void run(async () => { await fulfilAssetRequest(request.id, { assetId: chosen[request.id], issuedOn: todayIso(), condition: 'good', accessories: '', notes: '' }); return 'Asset issued.'; })}
                  >
                    Issue
                  </button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

export function MaintenanceTab() {
  const overview = useLoad(fetchMaintenanceOverview);
  const open = useLoad(() => fetchRepairs('open'));
  const [completing, setCompleting] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<'repaired' | 'beyond_repair'>('repaired');
  const [cost, setCost] = useState('');
  const [notes, setNotes] = useState('');
  const { failure, busy, run } = useAction(async () => {
    await Promise.all([overview.reload(), open.reload()]);
  });
  const rows = open.data ?? [];

  return (
    <div className="la-stack">
      <Alert error={failure ?? open.error ?? overview.error} />
      {overview.data ? (
        <Stats
          items={[
            ['Open repairs', rows.length],
            ['Overdue', overview.data.overdueRepairs],
            ['Average days', overview.data.averageRepairDays ?? '-'],
            ['Completed (90 days)', overview.data.repairsCompleted90Days],
            ['Warranty ending', overview.data.warrantyEnding],
          ]}
        />
      ) : null}
      <Panel title="Open repairs">
        {!open.loading && rows.length === 0 ? <Empty>Nothing is in repair.</Empty> : null}
        <ul className="la-list">
          {rows.map((repair) => (
            <li key={repair.id} className="la-kv">
              <strong>
                {repair.asset.assetTag} · {repair.asset.name}
              </strong>
              <span>
                {repair.issue} · {repair.vendor} · {repair.daysOpen} days open{repair.overdue ? ' · overdue' : ''}
                {repair.inWarranty ? ' · in warranty' : ''}
              </span>
              <div className="la-actions">
                <select className="la-input" aria-label="Repair stage" value={repair.stage} disabled={busy} onChange={(event) => void run(async () => { await setRepairStage(repair.id, event.target.value as RepairStage); return 'Stage updated.'; })}>
                  {REPAIR_STAGES.map((stage) => (
                    <option key={stage.value} value={stage.value}>
                      {stage.label}
                    </option>
                  ))}
                </select>
                <button type="button" className="ess-btn" onClick={() => setCompleting(completing === repair.id ? null : repair.id)}>
                  Complete
                </button>
              </div>
              {completing === repair.id ? (
                <form
                  className="la-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void run(async () => {
                      await completeRepair(repair.id, { outcome, completedOn: todayIso(), cost: cost === '' ? undefined : Number(cost), outcomeNotes: notes });
                      setCompleting(null);
                      setCost('');
                      setNotes('');
                      return 'Repair completed.';
                    });
                  }}
                >
                  <Field label="Outcome">
                    <select className="la-input" value={outcome} onChange={(event) => setOutcome(event.target.value as typeof outcome)}>
                      <option value="repaired">Repaired</option>
                      <option value="beyond_repair">Beyond repair</option>
                    </select>
                  </Field>
                  <Field label="Cost">
                    <input type="number" min={0} className="la-input" value={cost} onChange={(event) => setCost(event.target.value)} />
                  </Field>
                  <Field label="Notes">
                    <input className="la-input" required value={notes} onChange={(event) => setNotes(event.target.value)} />
                  </Field>
                  <div className="la-actions">
                    <button type="submit" className="ess-btn ess-btn-primary" disabled={busy}>
                      Save
                    </button>
                  </div>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

const TICKET_STATUSES = ['Open', 'InProgress', 'Resolved', 'Closed'] as const;

export function TicketsTab() {
  const tickets = useLoad(fetchAssetTickets);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const { failure, busy, run } = useAction(async () => {
    await tickets.reload();
  });
  const rows = tickets.data ?? [];

  return (
    <Panel title="Asset tickets" note="Faults, queries and loss reports raised by employees.">
      <Alert error={failure ?? tickets.error} />
      {tickets.loading && !tickets.data ? <Loading what="tickets" /> : null}
      {!tickets.loading && rows.length === 0 ? <Empty>No tickets.</Empty> : null}
      <ul className="la-list">
        {rows.map((ticket) => (
          <li key={ticket.id} className="la-kv">
            <strong>
              {ticket.reference} · {ticket.subject}
            </strong>
            <span>
              {ticket.type} · {ticket.priority} · {ticket.person?.name ?? 'Employee'} · {shortDate(ticket.createdAt)}
              {ticket.asset ? ` · ${ticket.asset.assetTag}` : ''}
            </span>
            {ticket.body ? <small>{ticket.body}</small> : null}
            <div className="la-actions">
              <select
                className="la-input"
                aria-label={`Status of ${ticket.reference}`}
                value={ticket.status}
                disabled={busy}
                onChange={(event) => void run(async () => { await updateAssetTicket(ticket.id, event.target.value, notes[ticket.id]); return `${ticket.reference} updated.`; })}
              >
                {TICKET_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {titleCase(status)}
                  </option>
                ))}
              </select>
              <input className="la-input" placeholder="Note for the employee" aria-label={`Note for ${ticket.reference}`} value={notes[ticket.id] ?? ''} onChange={(event) => setNotes({ ...notes, [ticket.id]: event.target.value })} />
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
