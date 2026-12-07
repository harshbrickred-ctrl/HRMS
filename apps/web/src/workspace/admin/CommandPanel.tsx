import type { ReactNode } from 'react';

export function CommandPanel({
  title,
  meta,
  actions,
  children,
  className,
}: {
  title: string;
  meta?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={['admin-panel', className].filter(Boolean).join(' ')}>
      <div className="admin-panel-head">
        <div>
          <h2>{title}</h2>
          {meta ? <p className="admin-panel-meta">{meta}</p> : null}
        </div>
        {actions ? <div className="admin-panel-actions">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}
