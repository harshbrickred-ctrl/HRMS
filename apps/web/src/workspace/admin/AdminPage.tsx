import type { ReactNode } from 'react';

export function AdminPage({
  title,
  subtitle,
  actions,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={['admin-page', className].filter(Boolean).join(' ')}>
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
