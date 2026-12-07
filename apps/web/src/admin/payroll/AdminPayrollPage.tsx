import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { showToast } from '../../ui/toast';
import {
  approvePayroll,
  currentSalaryMonth,
  fetchSalaryMonth,
  formatSalary,
  generateSalaries,
  lockSalaries,
  saveSalaryMonth,
  saveSalaryStructure,
  SALARY_MONTH_TEMPLATE,
  SALARY_TEMPLATE,
  uploadSalaryCsv,
  type SalaryRosterRow,
  type SalaryStructureDto,
} from '../api/payrollApi';
import { Alert, Check, Empty, Field, Loading, messageOf, Page, Panel, Stats, useLoad } from '../kit';

const STRUCTURE_FIELDS = [
  ['monthlyGross', 'Monthly gross'],
  ['basic', 'Basic'],
  ['hra', 'HRA'],
  ['da', 'DA'],
  ['otherAllowances', 'Other allowances'],
  ['statutoryBonus', 'Statutory bonus'],
  ['dailyAllowance', 'Daily allowance'],
  ['gratuityMonthly', 'Gratuity (monthly)'],
  ['leaveEncashment', 'Leave encashment'],
  ['ptMonthly', 'Professional tax (monthly)'],
  ['annualDeductions', 'Annual deductions'],
  ['ytdTaxable', 'Year-to-date taxable'],
  ['ytdTds', 'Year-to-date TDS'],
  ['ytdPt', 'Year-to-date PT'],
] as const;

const MONTH_FIELDS = [
  ['lopDays', 'Loss-of-pay days'],
  ['bonus', 'Bonus'],
  ['overtime', 'Overtime'],
  ['incentive', 'Incentive'],
  ['arrears', 'Arrears'],
  ['loanRecovery', 'Loan recovery'],
  ['advanceRecovery', 'Advance recovery'],
  ['otherDeduction', 'Other deduction'],
] as const;

type StructureKey = (typeof STRUCTURE_FIELDS)[number][0];
type MonthKey = (typeof MONTH_FIELDS)[number][0];

type Draft = {
  structure: Record<StructureKey, string>;
  pfOnActual: boolean;
  taxRegime: 'new' | 'old';
  month: Record<MonthKey, string>;
};

function draftFor(row: SalaryRosterRow): Draft {
  const saved = row.structure;
  const line = row.line;
  const structure = Object.fromEntries(
    STRUCTURE_FIELDS.map(([key]) => [key, String((saved as Record<string, unknown> | null)?.[key] ?? 0)]),
  ) as Record<StructureKey, string>;
  const month = Object.fromEntries(
    MONTH_FIELDS.map(([key]) => [key, String((line as Record<string, unknown> | null)?.[key] ?? 0)]),
  ) as Record<MonthKey, string>;
  return { structure, pfOnActual: saved?.pfOnActual ?? false, taxRegime: saved?.taxRegime ?? 'new', month };
}

function num(value: string) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.round(parsed) : 0;
}

function stateOf(row: SalaryRosterRow) {
  if (row.line?.status === 'locked') return 'Locked';
  if (row.line?.submittedToFinance && row.line.payoutGenerated) return 'Payout ready';
  if (row.line?.submittedToFinance) return 'Generated';
  if (row.line) return 'Calculated';
  return row.structure ? 'Not generated' : 'No structure';
}

function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export function AdminPayrollPage() {
  const [month, setMonth] = useState(currentSalaryMonth);
  const roster = useLoad(() => fetchSalaryMonth(month), [month]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploadKind, setUploadKind] = useState<'structure' | 'month'>('structure');
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const rows = roster.data ?? [];
  const selected = rows.find((row) => row.employeeId === selectedId) ?? null;
  const locked = rows.some((row) => row.line?.status === 'locked');
  const totals = rows.reduce(
    (sum, row) => ({ gross: sum.gross + (row.structure?.monthlyGross ?? row.line?.gross ?? 0), net: sum.net + (row.line?.netPay ?? 0) }),
    { gross: 0, net: 0 },
  );

  async function run(task: () => Promise<string>) {
    setBusy(true);
    try {
      const done = await task();
      await roster.reload();
      setFailure(null);
      showToast(done);
    } catch (err) {
      setFailure(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  const onGenerate = () =>
    run(async () => {
      const result = await generateSalaries(month);
      const problem = result.errors[0]?.message;
      return problem ? `Generated ${result.generated}. ${problem}` : `Generated ${result.generated} salary line${result.generated === 1 ? '' : 's'}.`;
    });
  const onApprove = () => run(async () => `Approved ${(await approvePayroll(month)).employees} salaries for payout.`);
  const onLock = () =>
    run(async () => {
      const result = await lockSalaries(month, !locked);
      return locked ? `Unlocked ${result.count} lines.` : `Locked ${result.count} lines.`;
    });
  const onUpload = (file: File) =>
    run(async () => {
      const result = await uploadSalaryCsv(uploadKind, await file.text(), month);
      const problem = result.errors[0];
      return problem ? `Updated ${result.updated}. Row ${problem.row}: ${problem.message}` : `Updated ${result.updated} employee${result.updated === 1 ? '' : 's'}.`;
    });

  return (
    <Page
      title="Payroll"
      subtitle="Set each structure, add the month's extras, generate salaries, approve and lock."
      actions={
        <input type="month" className="la-input" aria-label="Payroll month" value={month} onChange={(event) => event.target.value && setMonth(event.target.value)} />
      }
    >
      <Alert error={roster.error ?? failure} />
      <Stats items={[['Employees', rows.length], ['Fixed gross', formatSalary(totals.gross)], ['Net pay', formatSalary(totals.net)], ['Month', locked ? 'Locked' : 'Open']]} />
      <div className="la-actions">
        <button type="button" className="ess-btn ess-btn-primary" disabled={busy || locked} onClick={() => void onGenerate()}>
          Generate month
        </button>
        <button type="button" className="ess-btn" disabled={busy || rows.every((row) => !row.line)} onClick={() => void onApprove()}>
          Approve for payout
        </button>
        <button type="button" className="ess-btn" disabled={busy || rows.every((row) => !row.line)} onClick={() => void onLock()}>
          {locked ? 'Unlock month' : 'Lock month'}
        </button>
        <Link className="ess-btn ess-btn-ghost" to="/admin/payroll/payout">
          Go to payout
        </Link>
      </div>

      <Panel title="Bulk upload" note="Upload a CSV with one row per employee code.">
        <div className="la-filters">
          <select className="la-input" aria-label="CSV kind" value={uploadKind} onChange={(event) => setUploadKind(event.target.value as typeof uploadKind)}>
            <option value="structure">Salary structure CSV</option>
            <option value="month">This month's extras CSV</option>
          </select>
          <input
            type="file"
            accept=".csv,text/csv"
            aria-label="Upload salary CSV"
            disabled={busy}
            onChange={(event) => {
              const chosen = event.target.files?.[0];
              event.target.value = '';
              if (chosen) void onUpload(chosen);
            }}
          />
          <button type="button" className="ess-btn ess-btn-ghost" onClick={() => downloadText(uploadKind === 'structure' ? 'salary-structure-template.csv' : 'salary-month-template.csv', uploadKind === 'structure' ? SALARY_TEMPLATE : SALARY_MONTH_TEMPLATE)}>
            Download template
          </button>
        </div>
      </Panel>

      <div className="la-split">
        <Panel title="Roster">
          {roster.loading && !roster.data ? <Loading what="salaries" /> : null}
          {!roster.loading && rows.length === 0 ? <Empty>No employees.</Empty> : null}
          {rows.length ? (
            <div className="la-table-wrap">
              <table className="la-table">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Gross</th>
                    <th>Net</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.employeeId} className={row.employeeId === selectedId ? 'is-selected' : undefined}>
                      <td>
                        <button type="button" className="la-rowlink" onClick={() => setSelectedId(row.employeeId)}>
                          <strong>{row.name}</strong>
                          <small>{row.employeeCode}</small>
                        </button>
                      </td>
                      <td>{row.structure || row.line ? formatSalary(row.structure?.monthlyGross ?? row.line?.gross ?? 0) : '-'}</td>
                      <td>{row.line ? formatSalary(row.line.netPay) : '-'}</td>
                      <td>{stateOf(row)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </Panel>
        {selected ? (
          <EmployeeEditor key={`${selected.employeeId}:${month}`} row={selected} month={month} locked={selected.line?.status === 'locked'} onSaved={() => roster.reload()} />
        ) : (
          <Panel title="Employee salary">
            <Empty>Select an employee to edit their structure and this month's extras.</Empty>
          </Panel>
        )}
      </div>
    </Page>
  );
}

function EmployeeEditor({ row, month, locked, onSaved }: { row: SalaryRosterRow; month: string; locked: boolean; onSaved: () => Promise<void> }) {
  const [draft, setDraft] = useState<Draft>(() => draftFor(row));
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => setDraft(draftFor(row)), [row]);

  function structureBody() {
    const body: Partial<SalaryStructureDto> & { monthlyGross: number; taxRegime: 'new' | 'old' } = {
      monthlyGross: num(draft.structure.monthlyGross),
      taxRegime: draft.taxRegime,
      pfOnActual: draft.pfOnActual,
    };
    for (const [key] of STRUCTURE_FIELDS) {
      if (key !== 'monthlyGross') (body as Record<string, unknown>)[key] = num(draft.structure[key]);
    }
    return body;
  }

  async function submit(event: FormEvent, includeMonth: boolean) {
    event.preventDefault();
    setBusy(true);
    try {
      await saveSalaryStructure(row.employeeId, structureBody());
      if (includeMonth) {
        await saveSalaryMonth(row.employeeId, {
          month,
          ...Object.fromEntries(MONTH_FIELDS.map(([key]) => [key, num(draft.month[key])])),
        });
      }
      await onSaved();
      setFailure(null);
      showToast(includeMonth ? 'Salary calculated.' : 'Structure saved.');
    } catch (err) {
      setFailure(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  const line = row.line;
  const attendance = row.attendance;

  return (
    <Panel title={row.name} note={`${row.employeeCode}${row.designation ? ` · ${row.designation}` : ''}`}>
      <Alert error={failure} />
      {attendance ? (
        <p className="la-note">
          Attendance: {attendance.payableDays} payable of {attendance.workingDays} working days
          {attendance.unpaidLeave ? `, ${attendance.unpaidLeave} unpaid leave` : ''}.
          {attendance.note ? ` ${attendance.note}` : ''}
        </p>
      ) : null}
      {line ? (
        <Stats items={[['Gross', formatSalary(line.gross)], ['Net pay', formatSalary(line.netPay)], ['PF', formatSalary(line.eePf)], ['TDS', formatSalary(line.tds)]]} />
      ) : null}
      {line?.warning ? <p className="la-alert">{line.warning}</p> : null}
      <form className="la-form" onSubmit={(event) => void submit(event, true)}>
        <fieldset className="la-fieldset" disabled={locked || busy}>
          <legend>Fixed structure</legend>
          <div className="la-grid">
            {STRUCTURE_FIELDS.map(([key, label]) => (
              <Field key={key} label={label}>
                <input type="number" min={0} className="la-input" value={draft.structure[key]} onChange={(event) => setDraft({ ...draft, structure: { ...draft.structure, [key]: event.target.value } })} />
              </Field>
            ))}
            <Field label="Tax regime">
              <select className="la-input" value={draft.taxRegime} onChange={(event) => setDraft({ ...draft, taxRegime: event.target.value as 'new' | 'old' })}>
                <option value="new">New regime</option>
                <option value="old">Old regime</option>
              </select>
            </Field>
          </div>
          <Check label="Calculate PF on actual basic" checked={draft.pfOnActual} onChange={(value) => setDraft({ ...draft, pfOnActual: value })} />
        </fieldset>
        <fieldset className="la-fieldset" disabled={locked || busy}>
          <legend>This month</legend>
          <div className="la-grid">
            {MONTH_FIELDS.map(([key, label]) => (
              <Field key={key} label={label}>
                <input type="number" min={0} className="la-input" value={draft.month[key]} onChange={(event) => setDraft({ ...draft, month: { ...draft.month, [key]: event.target.value } })} />
              </Field>
            ))}
          </div>
        </fieldset>
        <div className="la-actions">
          <button type="button" className="ess-btn" disabled={locked || busy} onClick={(event) => void submit(event, false)}>
            Save structure only
          </button>
          <button type="submit" className="ess-btn ess-btn-primary" disabled={locked || busy}>
            Save and calculate
          </button>
        </div>
        {locked ? <p className="la-note">This month is locked. Unlock it to edit.</p> : null}
      </form>
      {row.statement ? (
        <details>
          <summary>Salary statement</summary>
          <div className="la-table-wrap">
            <table className="la-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>This month</th>
                  <th>Year to date</th>
                </tr>
              </thead>
              <tbody>
                {[...row.statement.earnings, ...row.statement.deductions].map((item) => (
                  <tr key={item.id}>
                    <td>{item.label}</td>
                    <td>{formatSalary(item.month)}</td>
                    <td>{formatSalary(item.ytd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ) : null}
    </Panel>
  );
}
