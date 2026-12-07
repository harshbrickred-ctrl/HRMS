import './kit.css';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

export function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong.';
}

export function formatDays(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function formatDate(iso: string) {
  const [year, month, day] = iso.slice(0, 10).split('-').map(Number);
  if (!year) return iso;
  return new Date(year, month - 1, day).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function dateRange(start: string, end: string) {
  return start.slice(0, 10) === end.slice(0, 10)
    ? formatDate(start)
    : `${formatDate(start)} to ${formatDate(end)}`;
}

export function Field({
  label,
  hint,
  children,
  wide,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={wide ? 'la-field is-wide' : 'la-field'}>
      <span>{label}</span>
      {children}
      {hint ? <small>{hint}</small> : null}
    </label>
  );
}

export function Check({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="la-check">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}

export function Alert({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p className="la-alert" role="alert">
      {error}
    </p>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="la-empty">{children}</p>;
}

/** A number that can also be "no limit" (stored as null). */
export function LimitField({
  label,
  value,
  onChange,
  offLabel,
  step = 1,
  hint,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  offLabel: string;
  step?: number;
  hint?: string;
}) {
  const unlimited = value === null;
  return (
    <div className="la-field">
      <span>{label}</span>
      <div className="la-inline">
        <input
          type="number"
          min={0}
          step={step}
          disabled={unlimited}
          value={unlimited ? '' : value}
          aria-label={label}
          onChange={(event) => onChange(event.target.value === '' ? 0 : Number(event.target.value))}
        />
        <Check label={offLabel} checked={unlimited} onChange={(on) => onChange(on ? null : 0)} />
      </div>
      {hint ? <small>{hint}</small> : null}
    </div>
  );
}

export function describeLimit(value: number | null, none: string, unit = 'days') {
  if (value === null) return 'No limit';
  if (value === 0) return none;
  return `${value} ${unit}`;
}

/** Loads data once (and again on `reload`). Keeps the last good value while reloading. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setData(await run());
      setError(null);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }, [run]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, loading, reload, setData };
}

export type TabItem<T extends string> = { id: T; label: string; badge?: number };

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: ReadonlyArray<TabItem<T>>;
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <nav className="la-tabs" role="tablist" aria-label={label}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={value === tab.id}
          className={value === tab.id ? 'is-on' : undefined}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
          {tab.badge ? <span className="la-badge">{tab.badge}</span> : null}
        </button>
      ))}
    </nav>
  );
}

export function Panel({
  title,
  note,
  actions,
  children,
}: {
  title?: string;
  note?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="la-panel">
      {title || actions ? (
        <div className="la-panel-head">
          <div>
            {title ? <h2>{title}</h2> : null}
            {note ? <p>{note}</p> : null}
          </div>
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Stats({ items }: { items: Array<[string, string | number]> }) {
  return (
    <dl className="la-stats">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Loading({ what }: { what: string }) {
  return <p className="la-empty">Loading {what}…</p>;
}

export function Page({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="la-page admin-page">
      <header className="admin-page-head">
        <div>
          <h1>{title}</h1>
          {subtitle ? <p className="admin-page-sub">{subtitle}</p> : null}
        </div>
        {actions ? <div className="admin-page-actions">{actions}</div> : null}
      </header>
      {children}
    </div>
  );
}

export function money(value: number | null | undefined) {
  if (value === null || value === undefined) return '-';
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
}