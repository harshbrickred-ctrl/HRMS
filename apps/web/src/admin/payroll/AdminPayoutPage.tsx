import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { showToast } from '../../ui/toast';
import {
  authoriseTransfer,
  cancelTransferBatch,
  createBankFile,
  createTransferBatch,
  currentSalaryMonth,
  fetchDirectPayout,
  fetchPayout,
  formatSalary,
  issueTransferOtp,
  reconcilePayout,
  registerBank,
  retryPayout,
  syncTransfer,
  verifyTransferOtp,
  type DirectPayout,
  type PayoutBatch,
  type PayoutRow,
  type TransferBatchView,
} from '../api/payrollApi';
import { Alert, Empty, Loading, messageOf, Page, Panel, Stats, Tabs, useLoad } from '../kit';

const TEMPLATES = [
  { id: 'hdfc', label: 'HDFC Salary Upload' },
  { id: 'icici', label: 'ICICI Corporate' },
  { id: 'sbi', label: 'SBI Corporate Salary' },
  { id: 'axis', label: 'Axis Salary Transfer' },
];

const OPEN_STATUS = ['pending', 'initiated', 'in_progress'];
const STATUS_LABEL: Record<string, string> = {
  pending: 'Waiting for confirmation',
  initiated: 'Ready to authorise',
  in_progress: 'Sent to RazorpayX',
  success: 'Paid',
  partial: 'Partly paid',
  failed: 'Failed',
  rejected: 'Cancelled',
  skipped: 'Not included',
};

function bankLabel(row: PayoutRow) {
  if (!row.eligible) return 'Missing bank details';
  if (row.paymentStatus === 'file') return 'Bank file ready';
  if (row.paymentStatus === 'direct') return 'In a direct transfer';
  if (row.paymentStatus === 'paid') return 'Paid';
  if (row.paymentStatus === 'failed') return 'Failed';
  return 'Ready';
}

function last4(account: string) {
  const digits = account.replace(/\s/g, '');
  return digits.length >= 4 ? `····${digits.slice(-4)}` : 'Missing';
}

function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([`\uFEFF${text}`], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

const METHODS = [
  { id: 'file', label: 'Bank file' },
  { id: 'direct', label: 'Direct transfer' },
] as const;

export function AdminPayoutPage() {
  const [month, setMonth] = useState(currentSalaryMonth);
  const [method, setMethod] = useState<'file' | 'direct'>('file');
  const payout = useLoad(() => fetchPayout(month), [month]);
  const batch = payout.data;

  return (
    <Page
      title="Payout"
      subtitle={
        batch
          ? `${batch.totalEmployees} employees · ${formatSalary(batch.totalNet)} · ${batch.approved ? 'Approved' : 'Not approved yet'}`
          : 'Pay approved salaries by bank file or direct transfer.'
      }
      actions={<input type="month" className="la-input" aria-label="Payout month" value={month} onChange={(event) => event.target.value && setMonth(event.target.value)} />}
    >
      <Tabs tabs={METHODS} value={method} onChange={setMethod} label="Payout method" />
      {!batch?.approved && !payout.loading ? (
        <p className="la-note">
          This month is not approved. Approve it from <Link to="/admin/payroll">Payroll</Link> before paying.
        </p>
      ) : null}
      <Alert error={payout.error} />
      {method === 'file' ? <BankFile month={month} batch={batch} loading={payout.loading} reload={payout.reload} /> : <DirectTransfer month={month} rows={batch?.rows ?? []} approved={Boolean(batch?.approved)} reload={payout.reload} />}
    </Page>
  );
}

const LISTS = [
  { id: 'ready', label: 'Ready' },
  { id: 'missing', label: 'Missing bank' },
  { id: 'paid', label: 'Paid' },
  { id: 'failed', label: 'Failed' },
] as const;

function BankFile({ month, batch, loading, reload }: { month: string; batch: PayoutBatch | null; loading: boolean; reload: () => Promise<void> }) {
  const [list, setList] = useState<(typeof LISTS)[number]['id']>('ready');
  const [template, setTemplate] = useState('hdfc');
  const [selected, setSelected] = useState<string[]>([]);
  const [utrs, setUtrs] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => batch?.rows ?? [], [batch]);

  useEffect(() => {
    setUtrs(Object.fromEntries(rows.map((row) => [row.employeeId, row.utr])));
  }, [rows]);
  useEffect(() => setSelected([]), [month, list]);

  const visible = rows.filter((row) => {
    if (list === 'missing') return !row.eligible;
    if (list === 'paid') return row.paymentStatus === 'paid';
    if (list === 'failed') return row.paymentStatus === 'failed';
    return row.eligible && row.paymentStatus !== 'paid' && row.paymentStatus !== 'failed';
  });
  const picked = rows.filter((row) => selected.includes(row.employeeId));
  const fileRows = picked.filter((row) => row.paymentStatus === 'file');
  const failedRows = picked.filter((row) => row.paymentStatus === 'failed');
  const pickedNet = picked.reduce((sum, row) => sum + row.netPay, 0);
  const allChecked = visible.length > 0 && visible.every((row) => selected.includes(row.employeeId));

  async function run(task: () => Promise<string>) {
    setBusy(true);
    try {
      const done = await task();
      await reload();
      setFailure(null);
      showToast(done);
    } catch (err) {
      setFailure(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  const onFile = () =>
    run(async () => {
      const result = await createBankFile(month, template, selected);
      downloadText(result.fileName, result.csv);
      setSelected([]);
      return 'Bank file downloaded. Upload it on the bank portal. Nothing is paid until you reconcile.';
    });

  const onReconcile = (status: 'paid' | 'failed') =>
    run(async () => {
      const updates = fileRows.map((row) => ({ employeeId: row.employeeId, status, utr: (utrs[row.employeeId] ?? '').trim() }));
      await reconcilePayout(month, updates);
      setSelected([]);
      return status === 'paid' ? 'Marked paid.' : 'Marked failed.';
    });

  const onRetry = () =>
    run(async () => {
      await retryPayout(month, failedRows.map((row) => row.employeeId));
      setSelected([]);
      return 'Failed payments are ready to pay again.';
    });

  const onStatement = (file: File) =>
    run(async () => {
      const lines = (await file.text()).replace(/^\uFEFF/, '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      const updates: Array<{ employeeId: string; status: 'paid' | 'failed'; utr?: string }> = [];
      for (const line of lines.slice(1)) {
        const [code, status, utr] = line.split(',').map((cell) => cell.trim().replace(/^"|"$/g, ''));
        const row = rows.find((item) => item.employeeCode === code);
        if (row) updates.push({ employeeId: row.employeeId, status: /^(success|paid|s)$/i.test(status) ? 'paid' : 'failed', utr });
      }
      if (!updates.length) throw new Error('No matching employees in that statement.');
      await reconcilePayout(month, updates);
      return 'Bank statement applied.';
    });

  return (
    <Panel title="Bank file" note="Download a file for your bank, pay it there, then mark the rows paid with the UTR.">
      <Alert error={failure} />
      <Tabs tabs={LISTS} value={list} onChange={setList} label="Payout list" />
      <div className="la-filters">
        <select className="la-input" aria-label="Bank template" value={template} onChange={(event) => setTemplate(event.target.value)}>
          {TEMPLATES.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
        <button type="button" className="ess-btn ess-btn-primary" disabled={busy || !batch?.approved || selected.length === 0} onClick={() => void onFile()}>
          Download bank file{selected.length ? ` (${selected.length}, ${formatSalary(pickedNet)})` : ''}
        </button>
        <label className="ess-btn">
          Upload statement
          <input
            type="file"
            accept=".csv,text/csv"
            hidden
            disabled={busy}
            onChange={(event) => {
              const chosen = event.target.files?.[0];
              event.target.value = '';
              if (chosen) void onStatement(chosen);
            }}
          />
        </label>
        {fileRows.length ? (
          <>
            <button type="button" className="ess-btn" disabled={busy || !fileRows.some((row) => (utrs[row.employeeId] ?? '').trim())} onClick={() => void onReconcile('paid')}>
              Mark paid
            </button>
            <button type="button" className="ess-btn ess-btn-danger" disabled={busy} onClick={() => void onReconcile('failed')}>
              Mark failed
            </button>
          </>
        ) : null}
        {list === 'failed' && failedRows.length ? (
          <button type="button" className="ess-btn" disabled={busy} onClick={() => void onRetry()}>
            Retry
          </button>
        ) : null}
      </div>
      {loading && !batch ? <Loading what="payout" /> : null}
      {visible.length === 0 && !loading ? <Empty>{rows.length === 0 ? 'Salaries have not been generated for this month.' : 'Nothing in this list.'}</Empty> : null}
      {visible.length ? (
        <div className="la-table-wrap">
          <table className="la-table">
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    aria-label="Select all"
                    checked={allChecked}
                    onChange={() => setSelected(allChecked ? [] : visible.map((row) => row.employeeId))}
                  />
                </th>
                <th>Employee</th>
                <th>Bank</th>
                <th>Amount</th>
                <th>Status</th>
                <th>UTR</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr key={row.employeeId}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Select ${row.name}`}
                      checked={selected.includes(row.employeeId)}
                      onChange={() => setSelected((current) => (current.includes(row.employeeId) ? current.filter((id) => id !== row.employeeId) : [...current, row.employeeId]))}
                    />
                  </td>
                  <td>
                    <strong>{row.name}</strong>
                    <small>{row.employeeCode}</small>
                  </td>
                  <td>
                    {row.bankName || 'No bank'}
                    <small>
                      {row.ifscCode || 'No IFSC'} · {last4(row.bankAccountNumber)}
                    </small>
                  </td>
                  <td>{formatSalary(row.netPay)}</td>
                  <td>{bankLabel(row)}</td>
                  <td>
                    <input
                      className="la-input"
                      aria-label={`UTR for ${row.name}`}
                      value={utrs[row.employeeId] ?? ''}
                      disabled={row.paymentStatus === 'paid'}
                      onChange={(event) => setUtrs({ ...utrs, [row.employeeId]: event.target.value })}
                    />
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

function blockReason(row: PayoutRow) {
  if (!row.eligible) return 'Bank account or IFSC is missing';
  if (row.paymentStatus === 'paid') return 'Already paid';
  if (row.paymentStatus === 'direct') return 'Already in a transfer';
  return '';
}

function DirectTransfer({ month, rows, approved, reload }: { month: string; rows: PayoutRow[]; approved: boolean; reload: () => Promise<void> }) {
  const direct = useLoad<DirectPayout>(() => fetchDirectPayout(month), [month]);
  const [picked, setPicked] = useState<string[]>([]);
  const [otp, setOtp] = useState('');
  const [code, setCode] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setPicked([]);
    setOtp('');
    setCode('');
  }, [month]);

  const data = direct.data;
  const connection = data?.connection ?? null;
  const open = data?.batches.find((batch) => OPEN_STATUS.includes(batch.status)) ?? null;
  const earlier = (data?.batches ?? []).filter((batch) => batch.id !== open?.id);
  const ready = rows.filter((row) => !blockReason(row));
  const chosen = ready.filter((row) => picked.includes(row.employeeId));
  const chosenNet = chosen.reduce((sum, row) => sum + row.netPay, 0);
  const step = !connection ? 0 : !open ? 1 : open.status === 'pending' ? 2 : open.status === 'initiated' ? 3 : 4;

  async function run(task: () => Promise<string | void>) {
    setBusy(true);
    try {
      const done = await task();
      await Promise.all([direct.reload(), reload()]);
      setFailure(null);
      if (done) showToast(done);
    } catch (err) {
      setFailure(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  if (!data) return direct.error ? <Alert error={direct.error} /> : <Loading what="direct transfer" />;

  return (
    <div className="la-stack">
      <Alert error={failure ?? direct.error} />
      <Panel
        title="RazorpayX"
        note={
          !data.configured
            ? `Keys are missing on the API server (${data.missing.join(', ')}).`
            : connection
              ? `Account ending ${connection.accountLast4} · ${connection.live ? 'Live' : 'Test mode, no real money moves'}`
              : 'Connect first. The key stays on the server and connecting sends no salary.'
        }
        actions={
          data.configured ? (
            <button
              type="button"
              className={connection ? 'ess-btn' : 'ess-btn ess-btn-primary'}
              disabled={busy}
              onClick={() => void run(async () => { await registerBank(); return 'RazorpayX connected. No salary has been sent.'; })}
            >
              {connection ? 'Reconnect' : 'Connect'}
            </button>
          ) : undefined
        }
      >
        <Stats items={[['Step', step === 0 ? 'Connect' : ['', 'Select employees', 'Confirm', 'Authorise', 'Awaiting UTR'][step]]]} />
      </Panel>

      {step === 1 ? (
        <Panel title="Who should be paid?" note="Only ticked people go into the batch. Paid rows are locked; a downloaded bank file is not a payment.">
          {!approved ? <p className="la-note">This month is not approved yet.</p> : null}
          <div className="la-table-wrap">
            <table className="la-table">
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label="Select all ready employees"
                      checked={ready.length > 0 && ready.every((row) => picked.includes(row.employeeId))}
                      onChange={() => setPicked(picked.length === ready.length ? [] : ready.map((row) => row.employeeId))}
                    />
                  </th>
                  <th>Employee</th>
                  <th>Bank</th>
                  <th>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const reason = blockReason(row);
                  return (
                    <tr key={row.employeeId}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Select ${row.name}`}
                          disabled={Boolean(reason)}
                          checked={picked.includes(row.employeeId) && !reason}
                          onChange={() => setPicked((current) => (current.includes(row.employeeId) ? current.filter((id) => id !== row.employeeId) : [...current, row.employeeId]))}
                        />
                      </td>
                      <td>
                        <strong>{row.name}</strong>
                        <small>{row.employeeCode}</small>
                      </td>
                      <td>
                        {row.bankName || 'No bank'}
                        <small>{last4(row.bankAccountNumber)}</small>
                      </td>
                      <td>{formatSalary(row.netPay)}</td>
                      <td>{reason || (row.paymentStatus === 'file' ? 'Ready, bank file was not paid' : 'Ready')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {rows.length === 0 ? <Empty>Salaries have not been generated for this month.</Empty> : null}
          <div className="la-actions">
            <span>{chosen.length ? `${chosen.length} selected · ${formatSalary(chosenNet)}` : 'Nobody selected'}</span>
            <button
              type="button"
              className="ess-btn ess-btn-primary"
              disabled={busy || !approved || chosen.length === 0}
              onClick={() => void run(async () => { const created = await createTransferBatch(month, chosen.map((row) => row.employeeId)); setPicked([]); setCode(''); return `${created.reference} has ${created.willPayCount} employees. Confirm it before anyone is paid.`; })}
            >
              Create batch
            </button>
          </div>
        </Panel>
      ) : null}

      {open && step === 2 ? (
        <Panel title={`Confirm ${open.reference}`} note={`${open.willPayCount} employees · ${formatSalary(open.totalAmount)}. Nothing is sent until you authorise.`}>
          <BatchPeople batch={open} />
          <div className="la-actions">
            <button type="button" className="ess-btn" disabled={busy} onClick={() => void run(async () => { await cancelTransferBatch(open.id); setCode(''); setOtp(''); return 'Batch cancelled.'; })}>
              Cancel batch
            </button>
            <button type="button" className="ess-btn ess-btn-primary" disabled={busy} onClick={() => void run(async () => { const issued = await issueTransferOtp(open.id); setCode(issued.confirmationCode); setOtp(''); })}>
              Get confirmation code
            </button>
          </div>
          {code ? (
            <div className="la-form">
              <p className="la-note">Type this code to confirm. It expires in 5 minutes: <strong>{code}</strong></p>
              <input className="la-input" aria-label="Confirmation code" inputMode="numeric" autoComplete="off" value={otp} onChange={(event) => setOtp(event.target.value)} />
              <button type="button" className="ess-btn ess-btn-primary" disabled={busy || otp.length !== 6} onClick={() => void run(async () => { await verifyTransferOtp(open.id, otp); setCode(''); setOtp(''); return 'Confirmed. Authorise the batch next.'; })}>
                Confirm batch
              </button>
            </div>
          ) : null}
        </Panel>
      ) : null}

      {open && step === 3 ? (
        <Panel title={`Authorise ${open.reference}`} note={open.canAuthorise ? `${open.willPayCount} employees · ${formatSalary(open.totalAmount)}. Salary stays unpaid until a UTR arrives.` : 'A finance authoriser must approve this batch. You can reject it.'}>
          <BatchPeople batch={open} />
          <div className="la-actions">
            <button type="button" className="ess-btn" disabled={busy || !open.canAuthorise} onClick={() => void run(async () => { await authoriseTransfer(open.id, 'reject'); return 'Transfer rejected.'; })}>
              Reject
            </button>
            <button type="button" className="ess-btn ess-btn-primary" disabled={busy || !open.canAuthorise} onClick={() => void run(async () => { await authoriseTransfer(open.id, 'approve'); return 'Sent to RazorpayX.'; })}>
              Authorise on RazorpayX
            </button>
          </div>
        </Panel>
      ) : null}

      {open && step === 4 ? (
        <Panel title={`${open.reference} is with RazorpayX`} note="Salary is marked paid only when RazorpayX returns a UTR.">
          {[...new Set(open.transactions.map((tx) => tx.skipReason).filter(Boolean))].map((note) => (
            <p key={note} className="la-alert">{note}</p>
          ))}
          <BatchPeople batch={open} showUtr />
          <div className="la-actions">
            <button type="button" className="ess-btn ess-btn-primary" disabled={busy} onClick={() => void run(async () => { const synced = await syncTransfer(open.id); const paid = synced.transactions.filter((tx) => tx.status === 'success').length; return paid ? `RazorpayX paid ${paid} with a UTR.` : 'Status refreshed. No UTR yet.'; })}>
              Refresh status
            </button>
          </div>
        </Panel>
      ) : null}

      {earlier.length ? (
        <Panel title="Earlier batches">
          {earlier.map((batch) => (
            <details key={batch.id}>
              <summary>
                {batch.reference} · {batch.willPayCount} employees · {formatSalary(batch.totalAmount)} · {STATUS_LABEL[batch.status] ?? batch.status}
              </summary>
              <BatchPeople batch={batch} showUtr />
            </details>
          ))}
        </Panel>
      ) : null}
    </div>
  );
}

function BatchPeople({ batch, showUtr = false }: { batch: TransferBatchView; showUtr?: boolean }) {
  const people = batch.transactions.filter((tx) => tx.status !== 'skipped');
  if (!people.length) return <Empty>No employees left in this batch.</Empty>;
  return (
    <div className="la-table-wrap">
      <table className="la-table">
        <thead>
          <tr>
            <th>Employee</th>
            <th>Amount</th>
            <th>Status</th>
            {showUtr ? <th>UTR</th> : null}
          </tr>
        </thead>
        <tbody>
          {people.map((tx) => (
            <tr key={tx.employeeId}>
              <td>
                <strong>{tx.name}</strong>
                <small>{tx.employeeCode}</small>
              </td>
              <td>{formatSalary(tx.amount)}</td>
              <td>{tx.skipReason || STATUS_LABEL[tx.status] || tx.status}</td>
              {showUtr ? <td>{tx.utr || '-'}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
