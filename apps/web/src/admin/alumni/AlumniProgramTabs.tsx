import { useState, type FormEvent } from 'react';
import { showToast } from '../../ui/toast';
import {
  archiveAnnouncement,
  cancelEvent,
  completeRehire,
  decideRequest,
  downloadReferralResume,
  fetchDocumentRequests,
  fetchHrAnnouncements,
  fetchHrApplications,
  fetchHrEvents,
  fetchHrJobs,
  fetchHrReferrals,
  issueRequest,
  publishAnnouncement,
  publishEvent,
  reviewRequest,
  saveAnnouncement,
  saveEvent,
  saveJob,
  setApplicationStatus,
  setJobStatus,
  startRehire,
  updateReferral,
  type HrApplication,
} from '../api/alumniApi';
import { Alert, Empty, Field, formatDate, formatDateTime, Loading, messageOf, Panel, useLoad } from '../kit';

function useRun(reload: () => Promise<unknown>) {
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
      setFailure(messageOf(err));
    } finally {
      setBusy(false);
    }
  }
  return { failure, busy, run };
}

export function AlumniRequestsTab() {
  const requests = useLoad(() => fetchDocumentRequests());
  const [title, setTitle] = useState('');
  const [period, setPeriod] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const { failure, busy, run } = useRun(requests.reload);
  const rows = requests.data ?? [];

  return (
    <Panel title="Document requests" note="Review each request, decide, then upload the document to issue it.">
      <Alert error={failure ?? requests.error} />
      {requests.loading && !requests.data ? <Loading what="requests" /> : null}
      {!requests.loading && rows.length === 0 ? <Empty>No requests.</Empty> : null}
      <ul className="la-list">
        {rows.map((request) => (
          <li key={request.id} className="la-kv">
            <strong>
              {request.typeLabel} for {request.alumni.fullName}
            </strong>
            <span>
              {request.status.replace('_', ' ')} · {request.period || 'No period'} · {formatDateTime(request.createdAt)}
            </span>
            {request.reason ? <small>{request.reason}</small> : null}
            {request.status === 'submitted' ? (
              <button type="button" className="ess-btn" disabled={busy} onClick={() => void run(async () => { await reviewRequest(request.id); return 'Marked under review.'; })}>
                Start review
              </button>
            ) : null}
            {request.status === 'submitted' || request.status === 'under_review' ? (
              <div className="la-form">
                <input className="la-input" placeholder="Note" aria-label={`Note for request ${request.id}`} value={note} onChange={(event) => setNote(event.target.value)} />
                <div className="la-actions">
                  <button type="button" className="ess-btn ess-btn-danger" disabled={busy || !note.trim()} onClick={() => void run(async () => { await decideRequest(request.id, 'reject', note); setNote(''); return 'Request rejected.'; })}>
                    Reject
                  </button>
                  <button type="button" className="ess-btn" disabled={busy} onClick={() => void run(async () => { await decideRequest(request.id, 'approve', note); setNote(''); return 'Request approved.'; })}>
                    Approve
                  </button>
                </div>
              </div>
            ) : null}
            {request.status === 'approved' ? (
              <form
                className="la-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (file) void run(async () => { await issueRequest(request.id, { title, period }, file); setFile(null); return 'Document issued.'; });
                }}
              >
                <Field label="Title">
                  <input className="la-input" value={title} onChange={(event) => setTitle(event.target.value)} />
                </Field>
                <Field label="Period">
                  <input className="la-input" value={period} onChange={(event) => setPeriod(event.target.value)} />
                </Field>
                <Field label="Document">
                  <input type="file" required onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
                </Field>
                <div className="la-actions">
                  <button type="submit" className="ess-btn ess-btn-primary" disabled={busy || !file}>
                    Issue document
                  </button>
                </div>
              </form>
            ) : null}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const REFERRAL_NEXT = ['screening', 'interviewing', 'offered', 'hired', 'rejected'];

export function AlumniReferralsTab() {
  const referrals = useLoad(() => fetchHrReferrals());
  const { failure, busy, run } = useRun(referrals.reload);
  const rows = referrals.data ?? [];
  return (
    <Panel title="Referrals" note="Candidates referred by alumni.">
      <Alert error={failure ?? referrals.error} />
      {referrals.loading && !referrals.data ? <Loading what="referrals" /> : null}
      {!referrals.loading && rows.length === 0 ? <Empty>No referrals.</Empty> : null}
      <ul className="la-list">
        {rows.map((referral) => (
          <li key={referral.id} className="la-kv">
            <strong>
              {referral.candidateName} · referred by {referral.alumni.fullName}
            </strong>
            <span>
              {referral.job?.title ?? 'General'} · {referral.status} · reward {referral.rewardStatus.replace('_', ' ')}
            </span>
            <div className="la-actions">
              <select className="la-input" aria-label={`Status of ${referral.candidateName}`} value={referral.status} disabled={busy} onChange={(event) => void run(async () => { await updateReferral(referral.id, { status: event.target.value }); return 'Referral updated.'; })}>
                {[referral.status, ...REFERRAL_NEXT.filter((status) => status !== referral.status)].map((status) => (
                  <option key={status}>{status}</option>
                ))}
              </select>
              {referral.hasResume ? (
                <button type="button" className="ess-btn" onClick={() => void downloadReferralResume(referral)}>
                  Resume
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function AlumniAnnouncementsTab() {
  const posts = useLoad(fetchHrAnnouncements);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [kind, setKind] = useState<'announcement' | 'newsletter'>('announcement');
  const { failure, busy, run } = useRun(posts.reload);

  return (
    <div className="la-split">
      <Panel title="Announcements and newsletters">
        <Alert error={failure ?? posts.error} />
        {!posts.loading && (posts.data ?? []).length === 0 ? <Empty>Nothing yet.</Empty> : null}
        <ul className="la-list">
          {(posts.data ?? []).map((post) => (
            <li key={post.id} className="la-kv">
              <strong>{post.title}</strong>
              <span>
                {post.kind} · {post.status} · {post.audienceLabel}
              </span>
              <div className="la-actions">
                {post.status === 'draft' ? (
                  <button type="button" className="ess-btn ess-btn-primary" disabled={busy} onClick={() => void run(async () => { await publishAnnouncement(post.id); return 'Published.'; })}>
                    Publish
                  </button>
                ) : null}
                {post.status !== 'archived' ? (
                  <button type="button" className="ess-btn" disabled={busy} onClick={() => void run(async () => { await archiveAnnouncement(post.id); return 'Archived.'; })}>
                    Archive
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="New post">
        <form
          className="la-form"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => { await saveAnnouncement(null, { kind, title, body }); setTitle(''); setBody(''); return 'Draft saved.'; });
          }}
        >
          <Field label="Type">
            <select className="la-input" value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}>
              <option value="announcement">Announcement</option>
              <option value="newsletter">Newsletter</option>
            </select>
          </Field>
          <Field label="Title">
            <input className="la-input" required value={title} onChange={(event) => setTitle(event.target.value)} />
          </Field>
          <Field label="Body" wide>
            <textarea className="la-input" required rows={5} value={body} onChange={(event) => setBody(event.target.value)} />
          </Field>
          <div className="la-actions">
            <button type="submit" className="ess-btn ess-btn-primary" disabled={busy}>
              Save draft
            </button>
          </div>
        </form>
      </Panel>
    </div>
  );
}

export function AlumniEventsTab() {
  const events = useLoad(fetchHrEvents);
  const [form, setForm] = useState({ title: '', startsAt: '', venue: '', description: '' });
  const { failure, busy, run } = useRun(events.reload);

  return (
    <div className="la-split">
      <Panel title="Events">
        <Alert error={failure ?? events.error} />
        {!events.loading && (events.data ?? []).length === 0 ? <Empty>No events.</Empty> : null}
        <ul className="la-list">
          {(events.data ?? []).map((item) => (
            <li key={item.id} className="la-kv">
              <strong>{item.title}</strong>
              <span>
                {formatDateTime(item.startsAt)} · {item.venue || 'No venue'} · {item.status} · {item.counts.going} going
              </span>
              <div className="la-actions">
                {item.status === 'draft' ? (
                  <button type="button" className="ess-btn ess-btn-primary" disabled={busy} onClick={() => void run(async () => { const result = await publishEvent(item.id); return `Published. ${result.emailed} invited.`; })}>
                    Publish
                  </button>
                ) : null}
                {item.status !== 'cancelled' ? (
                  <button type="button" className="ess-btn ess-btn-danger" disabled={busy} onClick={() => void run(async () => { await cancelEvent(item.id); return 'Event cancelled.'; })}>
                    Cancel
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="New event">
        <form
          className="la-form"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => { await saveEvent(null, { ...form, startsAt: new Date(form.startsAt).toISOString() }); setForm({ title: '', startsAt: '', venue: '', description: '' }); return 'Draft saved.'; });
          }}
        >
          <Field label="Title">
            <input className="la-input" required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
          </Field>
          <Field label="Starts">
            <input type="datetime-local" className="la-input" required value={form.startsAt} onChange={(event) => setForm({ ...form, startsAt: event.target.value })} />
          </Field>
          <Field label="Venue">
            <input className="la-input" value={form.venue} onChange={(event) => setForm({ ...form, venue: event.target.value })} />
          </Field>
          <Field label="Description" wide>
            <textarea className="la-input" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </Field>
          <div className="la-actions">
            <button type="submit" className="ess-btn ess-btn-primary" disabled={busy}>
              Save draft
            </button>
          </div>
        </form>
      </Panel>
    </div>
  );
}

export function AlumniJobsTab() {
  const jobs = useLoad(fetchHrJobs);
  const applications = useLoad(() => fetchHrApplications());
  const [form, setForm] = useState({ title: '', departmentName: '', location: '', description: '' });
  const { failure, busy, run } = useRun(async () => {
    await Promise.all([jobs.reload(), applications.reload()]);
  });

  return (
    <div className="la-stack">
      <Alert error={failure ?? jobs.error ?? applications.error} />
      <div className="la-split">
        <Panel title="Openings">
          {!jobs.loading && (jobs.data ?? []).length === 0 ? <Empty>No openings.</Empty> : null}
          <ul className="la-list">
            {(jobs.data ?? []).map((job) => (
              <li key={job.id} className="la-kv">
                <strong>{job.title}</strong>
                <span>
                  {[job.departmentName, job.location].filter(Boolean).join(' · ') || 'No department'} · {job.status} · {job.applications ?? 0} applications
                </span>
                <div className="la-actions">
                  {job.status !== 'open' ? (
                    <button type="button" className="ess-btn ess-btn-primary" disabled={busy} onClick={() => void run(async () => { await setJobStatus(job.id, 'open'); return 'Opening is live.'; })}>
                      Open
                    </button>
                  ) : null}
                  {job.status === 'open' ? (
                    <button type="button" className="ess-btn" disabled={busy} onClick={() => void run(async () => { await setJobStatus(job.id, 'closed'); return 'Opening closed.'; })}>
                      Close
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="New opening">
          <form
            className="la-form"
            onSubmit={(event) => {
              event.preventDefault();
              void run(async () => { await saveJob(null, form); setForm({ title: '', departmentName: '', location: '', description: '' }); return 'Draft saved.'; });
            }}
          >
            <Field label="Title">
              <input className="la-input" required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
            </Field>
            <Field label="Department">
              <input className="la-input" value={form.departmentName} onChange={(event) => setForm({ ...form, departmentName: event.target.value })} />
            </Field>
            <Field label="Location">
              <input className="la-input" value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} />
            </Field>
            <Field label="Description" wide>
              <textarea className="la-input" required value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
            </Field>
            <div className="la-actions">
              <button type="submit" className="ess-btn ess-btn-primary" disabled={busy}>
                Save draft
              </button>
            </div>
          </form>
        </Panel>
      </div>
      <Panel title="Applications" note="Alumni who applied to come back.">
        {!applications.loading && (applications.data ?? []).length === 0 ? <Empty>No applications.</Empty> : null}
        <ul className="la-list">
          {(applications.data ?? []).map((application) => (
            <ApplicationRow key={application.id} application={application} busy={busy} run={run} />
          ))}
        </ul>
      </Panel>
    </div>
  );
}

function ApplicationRow({ application, busy, run }: { application: HrApplication; busy: boolean; run: (task: () => Promise<string>) => Promise<void> }) {
  const [joiningDate, setJoiningDate] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [password, setPassword] = useState('');
  const rehire = application.rehire;

  function onStart(event: FormEvent) {
    event.preventDefault();
    void run(async () => { await startRehire(application.id, { joiningDate, workEmail }); return 'Rehire started.'; });
  }

  return (
    <li className="la-kv">
      <strong>
        {application.alumni.fullName} for {application.job.title}
      </strong>
      <span>
        {application.status} · applied {formatDate(application.createdAt)} · {application.alumni.tenure}
      </span>
      {application.note ? <small>{application.note}</small> : null}
      {['applied', 'shortlisted', 'interviewing'].includes(application.status) ? (
        <div className="la-actions">
          {['shortlisted', 'interviewing', 'offered', 'rejected'].filter((status) => status !== application.status).map((status) => (
            <button key={status} type="button" className="ess-btn" disabled={busy} onClick={() => void run(async () => { await setApplicationStatus(application.id, status, ''); return `Marked ${status}.`; })}>
              {status}
            </button>
          ))}
        </div>
      ) : null}
      {application.status === 'offered' && !rehire ? (
        <form className="la-form" onSubmit={onStart}>
          <Field label="Joining date">
            <input type="date" className="la-input" required value={joiningDate} onChange={(event) => setJoiningDate(event.target.value)} />
          </Field>
          <Field label="New work email">
            <input type="email" className="la-input" required value={workEmail} onChange={(event) => setWorkEmail(event.target.value)} />
          </Field>
          <div className="la-actions">
            <button type="submit" className="ess-btn ess-btn-primary" disabled={busy}>
              Start rehire
            </button>
          </div>
        </form>
      ) : null}
      {rehire && rehire.status === 'initiated' ? (
        <form
          className="la-form"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => { await completeRehire(rehire.id, { password, roleCodes: ['EMP'] }); setPassword(''); return 'Rehire complete. The employee account is ready.'; });
          }}
        >
          <Field label="Temporary password">
            <input type="password" className="la-input" required minLength={8} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
          </Field>
          <div className="la-actions">
            <button type="submit" className="ess-btn ess-btn-primary" disabled={busy}>
              Complete rehire
            </button>
          </div>
        </form>
      ) : null}
    </li>
  );
}
