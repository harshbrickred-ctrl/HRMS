import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export type ModuleCardItem = {
  to: string;
  label: string;
  detail: string;
};

export function ModuleCard({ to, label, detail }: ModuleCardItem) {
  return (
    <Link to={to} className="admin-module-card">
      <strong>{label}</strong>
      <span>{detail}</span>
    </Link>
  );
}

export function ModuleGrid({ children }: { children: ReactNode }) {
  return <div className="admin-modules admin-stagger">{children}</div>;
}
