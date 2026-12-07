/**
 * The workflow report returns links meant for HR and managers. Admins have their own
 * routes, so map each one to the admin page that handles the same work.
 */
export function adminHref(href: string): string {
  if (href.startsWith('/admin')) return href;
  if (href === '/manager/inbox' || href.startsWith('/hr/leave')) return '/admin/leave';
  if (href.startsWith('/hr/attendance')) return '/admin/attendance';
  if (href.startsWith('/hr/salary') || href.startsWith('/finance')) return '/admin/payroll';
  if (href.startsWith('/hr/documents')) return '/admin/documents';
  if (href.startsWith('/it')) return '/admin/assets';
  return '/admin';
}
