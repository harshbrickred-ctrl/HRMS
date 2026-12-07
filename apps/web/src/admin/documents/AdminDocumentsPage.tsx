import { useState, type FormEvent } from 'react';
import { showToast } from '../../ui/toast';
import { downloadEmployeePayslip, fetchEmployeePayslips, uploadEmployeePayslip } from '../api/payslipsApi';
import { deleteHrDocument, downloadHrDocument, fetchHrEmployee, fetchHrEmployees, uploadHrDocument } from '../api/workforceApi';
import { Alert, Empty, Field, formatDate, formatDateTime, Loading, messageOf, Page, Panel, Tabs, useLoad } from '../kit';

const TABS = [
  { id: 'files', label: 'Documents' },
  { id: 'payslips', label: 'Payslips' },
] as const;

const CATEGORIES = ['General', 'Identity', 'Offer letter', 'Contract', 'Certificate', 'Policy acknowledgement', 'Other'];

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function AdminDocumentsPage() {
  const people = useLoad(fetchHrEmployees);
  const [employeeId, setEmployeeId] = useState('');
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('files');

  return (
    <Page title="Documents" subtitle="Employee files and payslips.">
      <Panel title="Employee">
        <Alert error={people.error} />
        <select className="la-input" aria-label="Employee" value={employeeId} onChange={(event) => setEmployeeId(event.target.value)}>
          <option value="">Select an employee</option>
          {(people.data ?? []).map((person) => (
            <option key={person.id} value={person.id}>
              {person.employeeCode} · {person.firstName} {person.lastName}
            </option>
          ))}
        </select>
      </Panel>
      {employeeId ? (
        <>
          <Tabs tabs={TABS} value={tab} onChange={setTab} label="Document sections" />
          {tab === 'files' ? <FilesTab key={employeeId} employeeId={employeeId} /> : <PayslipsTab key={employeeId} employeeId={employeeId} />}
        </>
      ) : (
        <Empty>Choose an employee to manage their documents.</Empty>
      )}
    </Page>
  );
}

function FilesTab({ employeeId }: { employeeId: string }) {
  const detail = useLoad(() => fetchHrEmployee(employeeId), [employeeId]);
  const [file, setFile] = useState<File | null>(null);
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [failure, setFailure] = useState<string | null>(null);
  const documents = detail.data?.documents ?? [];

  async function onUpload(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    try {
      await uploadHrDocument(employeeId, file, category);
      setFile(null);
      setFailure(null);
      showToast('Document uploaded.');
      await detail.reload();
    } catch (err) {
      setFailure(messageOf(err));
    }
  }

  async function onDelete(documentId: string) {
    if (!window.confirm('Delete this document?')) return;
    try {
      await deleteHrDocument(employeeId, documentId);
      showToast('Document deleted.');
      await detail.reload();
    } catch (err) {
      setFailure(messageOf(err));
    }
  }

  return (
    <div className="la-split">
      <Panel title="Files">
        <Alert error={detail.error ?? failure} />
        {detail.loading && !detail.data ? <Loading what="documents" /> : null}
        {!detail.loading && documents.length === 0 ? <Empty>No documents yet.</Empty> : null}
        <ul className="la-list">
          {documents.map((document) => (
            <li key={document.id} className="la-kv">
              <strong>{document.fileName}</strong>
              <span>
                {document.category} · {formatDateTime(document.uploadedAt)}
              </span>
              <div className="la-actions">
                <button type="button" className="ess-btn" onClick={() => void downloadHrDocument(employeeId, document.id, document.fileName)}>
                  Download
                </button>
                <button type="button" className="ess-btn ess-btn-danger" onClick={() => void onDelete(document.id)}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Upload a document">
        <form className="la-form" onSubmit={(event) => void onUpload(event)}>
          <Field label="Category">
            <select className="la-input" value={category} onChange={(event) => setCategory(event.target.value)}>
              {CATEGORIES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </Field>
          <Field label="File">
            <input type="file" required onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
          </Field>
          <div className="la-actions">
            <button type="submit" className="ess-btn ess-btn-primary" disabled={!file}>
              Upload
            </button>
          </div>
        </form>
      </Panel>
    </div>
  );
}

function PayslipsTab({ employeeId }: { employeeId: string }) {
  const payslips = useLoad(() => fetchEmployeePayslips(employeeId), [employeeId]);
  const [month, setMonth] = useState(currentMonth());
  const [label, setLabel] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const rows = payslips.data ?? [];

  async function onUpload(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    try {
      await uploadEmployeePayslip(employeeId, month, label || `Payslip ${month}`, file);
      setFile(null);
      setLabel('');
      setFailure(null);
      showToast('Payslip uploaded.');
      await payslips.reload();
    } catch (err) {
      setFailure(messageOf(err));
    }
  }

  return (
    <div className="la-split">
      <Panel title="Payslips">
        <Alert error={payslips.error ?? failure} />
        {payslips.loading && !payslips.data ? <Loading what="payslips" /> : null}
        {!payslips.loading && rows.length === 0 ? <Empty>No payslips yet.</Empty> : null}
        <ul className="la-list">
          {rows.map((slip) => (
            <li key={slip.id} className="la-kv">
              <strong>{slip.label}</strong>
              <span>
                {slip.month} · uploaded {formatDate(slip.uploadedAt)}
              </span>
              <button type="button" className="ess-btn" onClick={() => void downloadEmployeePayslip(employeeId, slip.id, slip.fileName)}>
                Download
              </button>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Upload a payslip">
        <form className="la-form" onSubmit={(event) => void onUpload(event)}>
          <Field label="Month">
            <input type="month" className="la-input" required value={month} onChange={(event) => setMonth(event.target.value)} />
          </Field>
          <Field label="Label">
            <input className="la-input" placeholder={`Payslip ${month}`} value={label} onChange={(event) => setLabel(event.target.value)} />
          </Field>
          <Field label="PDF">
            <input type="file" accept="application/pdf" required onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
          </Field>
          <div className="la-actions">
            <button type="submit" className="ess-btn ess-btn-primary" disabled={!file}>
              Upload
            </button>
          </div>
        </form>
      </Panel>
    </div>
  );
}
