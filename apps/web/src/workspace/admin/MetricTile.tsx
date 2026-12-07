import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

type MetricTileProps = {
  label: string;
  value: string | number;
  hint?: string;
  to?: string;
  onClick?: () => void;
  active?: boolean;
};

export function MetricTile({ label, value, hint, to, onClick, active }: MetricTileProps) {
  const className = ['admin-metric', active ? 'is-active' : ''].filter(Boolean).join(' ');
  const body = (
    <>
      <p className="admin-metric-label">{label}</p>
      <p className="admin-metric-value">{value}</p>
      {hint ? <p className="admin-metric-hint">{hint}</p> : null}
    </>
  );

  if (to) {
    return (
      <Link to={to} className={className}>
        {body}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button type="button" className={className} onClick={onClick} aria-pressed={active}>
        {body}
      </button>
    );
  }

  return <article className={className}>{body}</article>;
}

export function MetricRow({ children }: { children: ReactNode }) {
  return <div className="admin-metrics admin-stagger">{children}</div>;
}
