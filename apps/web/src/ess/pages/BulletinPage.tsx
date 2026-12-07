import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { showToast } from '../../ui/toast';
import {
  BULLETIN_CATEGORIES,
  createBulletin,
  deleteBulletin,
  fetchBulletins,
  updateBulletin,
  type BulletinDto,
} from '../../workspace/bulletinApi';

function todayInput() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function formatNoticeDate(iso: string) {
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day) return iso;
  return new Date(year, month - 1, day).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong.';
}

const emptyForm = () => ({
  title: '',
  category: BULLETIN_CATEGORIES[0] as string,
  content: '',
  noticeDate: todayInput(),
});

export function BulletinPage() {
  const { can } = useAuth();
  const canManage = can('bulletin.manage');
  const [notices, setNotices] = useState<BulletinDto[]>([]);
  const [filter, setFilter] = useState<string>('All');
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function load() {
    fetchBulletins()
      .then((rows) => {
        setNotices(rows);
        setError(null);
      })
      .catch((err: unknown) => setError(messageOf(err)));
  }

  useEffect(() => {
    load();
  }, []);

  const visible = useMemo(
    () => (filter === 'All' ? notices : notices.filter((item) => item.category === filter)),
    [filter, notices],
  );

  function resetForm() {
    setForm(emptyForm());
    setEditingId(null);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!form.title.trim() || !form.content.trim() || !form.noticeDate) return;
    setBusy(true);
    try {
      const input = {
        title: form.title.trim(),
        category: form.category,
        content: form.content.trim(),
        noticeDate: form.noticeDate,
      };
      if (editingId) {
        await updateBulletin(editingId, input);
        showToast('Notice updated.');
      } else {
        await createBulletin(input);
        showToast('Notice posted. Every employee has been notified.');
      }
      resetForm();
      setFilter('All');
      load();
    } catch (err: unknown) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  function startEdit(item: BulletinDto) {
    setEditingId(item.id);
    setForm({
      title: item.title,
      category: item.category,
      content: item.content,
      noticeDate: item.noticeDate,
    });
    setError(null);
  }

  async function remove(item: BulletinDto) {
    if (!window.confirm(`Remove “${item.title}”?`)) return;
    setBusy(true);
    try {
      await deleteBulletin(item.id);
      if (editingId === item.id) resetForm();
      showToast('Notice removed.');
      load();
    } catch (err: unknown) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ess-section-stack">
      <div className="ess-insights">
        <article className="ess-panel ess-insight">
          <p className="ess-muted">Notices</p>
          <p className="ess-insight-value">{notices.length}</p>
        </article>
        <article className="ess-panel ess-insight">
          <p className="ess-muted">Showing</p>
          <p className="ess-insight-value">{visible.length}</p>
        </article>
        <article className="ess-panel ess-insight">
          <p className="ess-muted">Who can post</p>
          <p className="ess-insight-value">{canManage ? 'You' : 'HR'}</p>
        </article>
      </div>
      {error ? <p className="ess-alert">{error}</p> : null}

      <div className={canManage ? 'ess-att-split' : undefined}>
        <section className="ess-panel">
          <div className="ess-att-toolbar">
            <h2>Company bulletin</h2>
            <div className="ess-tabs" role="tablist" aria-label="Bulletin category">
              {['All', ...BULLETIN_CATEGORIES].map((category) => (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={filter === category}
                  className={filter === category ? 'ess-tab is-active' : 'ess-tab'}
                  onClick={() => setFilter(category)}
                >
                  {category}
                </button>
              ))}
            </div>
          </div>
          {visible.length === 0 ? (
            <p className="ess-empty">No notices yet.</p>
          ) : (
            <ul className="ess-list">
              {visible.map((item) => (
                <li key={item.id} className="ess-list-item">
                  <div className="ess-leave-request-head">
                    <strong>{item.title}</strong>
                    <span className="ess-chip">{item.category}</span>
                  </div>
                  <span className="ess-list-meta">
                    <span>{formatNoticeDate(item.noticeDate)}</span>
                    <span>{item.authorName}</span>
                  </span>
                  <p className="ess-bulletin-body">{item.content}</p>
                  {canManage ? (
                    <div className="ess-actions">
                      <button type="button" className="ess-btn ess-btn-ghost" onClick={() => startEdit(item)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="ess-btn ess-btn-danger"
                        disabled={busy}
                        onClick={() => void remove(item)}
                      >
                        Remove
                      </button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        {canManage ? (
          <section className="ess-panel">
            <h2>{editingId ? 'Edit notice' : 'New notice'}</h2>
            <p className="ess-muted">
              Title, date, category, and content go to every employee. A new notice also lands in their notifications.
            </p>
            <form className="ess-form" onSubmit={(event) => void onSubmit(event)}>
              <div className="ess-field">
                <label htmlFor="bulletin-title">Title</label>
                <input
                  id="bulletin-title"
                  value={form.title}
                  maxLength={160}
                  required
                  onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                />
              </div>
              <div className="ess-field">
                <label htmlFor="bulletin-date">Date</label>
                <input
                  id="bulletin-date"
                  type="date"
                  value={form.noticeDate}
                  required
                  onChange={(event) => setForm((current) => ({ ...current, noticeDate: event.target.value }))}
                />
              </div>
              <div className="ess-field">
                <label htmlFor="bulletin-category">Category</label>
                <select
                  id="bulletin-category"
                  value={form.category}
                  onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}
                >
                  {BULLETIN_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>
              <div className="ess-field">
                <label htmlFor="bulletin-content">Content</label>
                <textarea
                  id="bulletin-content"
                  value={form.content}
                  maxLength={4000}
                  required
                  onChange={(event) => setForm((current) => ({ ...current, content: event.target.value }))}
                />
              </div>
              <div className="ess-actions">
                <button type="submit" className="ess-btn ess-btn-primary" disabled={busy}>
                  {editingId ? 'Save changes' : 'Post to everyone'}
                </button>
                {editingId ? (
                  <button type="button" className="ess-btn ess-btn-ghost" onClick={resetForm}>
                    Cancel
                  </button>
                ) : null}
              </div>
            </form>
          </section>
        ) : null}
      </div>
    </div>
  );
}
