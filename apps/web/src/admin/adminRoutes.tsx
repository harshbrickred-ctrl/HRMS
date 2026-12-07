import { Outlet, Route } from 'react-router-dom';
import { ProtectedRoute } from '../auth/ProtectedRoute';
import { AdminRolesPage } from '../pages/AdminRolesPage';
import { ADMIN_ROLES } from '../workspace/roleCatalog';
import { AdminAlumniPage } from './alumni/AdminAlumniPage';
import { AdminAssetsPage } from './assets/AdminAssetsPage';
import { AdminAttendancePage } from './attendance/AdminAttendancePage';
import { AdminAuditPage } from './audit/AdminAuditPage';
import { AdminDocumentsPage } from './documents/AdminDocumentsPage';
import { LeaveAdminPage } from './leave/LeaveAdminPage';
import { AdminOverviewPage } from './insight/AdminOverviewPage';
import { AdminReportsPage, AdminWorkflowsPage } from './insight/AdminReportsPage';
import { AdminPayoutPage } from './payroll/AdminPayoutPage';
import { AdminPayrollPage } from './payroll/AdminPayrollPage';
import { AdminJobsPage, AdminNotificationsPage, AdminSettingsPage } from './platform/PlatformPages';
import { AdminDirectoryPage } from './workforce/AdminDirectoryPage';
import { AdminEmployeesPage } from './workforce/AdminEmployeesPage';
import { AdminOrganizationPage } from './workforce/AdminOrganizationPage';

function AdminOutlet() {
  return (
    <ProtectedRoute roles={ADMIN_ROLES}>
      <Outlet />
    </ProtectedRoute>
  );
}

function Guard({ permission, children }: { permission: string; children: React.ReactNode }) {
  return <ProtectedRoute permission={permission}>{children}</ProtectedRoute>;
}

/**
 * The admin portal. Every path is under /admin and every page is admin-only: none of
 * these routes are shared with HR, IT, finance, manager or leadership.
 */
export function adminRoutes() {
  return (
    <Route path="/admin" element={<AdminOutlet />}>
      <Route index element={<AdminOverviewPage />} />

      <Route path="employees" element={<Guard permission="admin.workforce.manage"><AdminEmployeesPage /></Guard>} />
      <Route path="organization" element={<Guard permission="admin.workforce.manage"><AdminOrganizationPage /></Guard>} />
      <Route path="directory" element={<Guard permission="admin.workforce.manage"><AdminDirectoryPage /></Guard>} />

      <Route path="leave" element={<Guard permission="admin.leave.manage"><LeaveAdminPage /></Guard>} />
      <Route path="attendance" element={<Guard permission="admin.attendance.manage"><AdminAttendancePage /></Guard>} />
      <Route path="payroll" element={<Guard permission="admin.payroll.manage"><AdminPayrollPage /></Guard>} />
      <Route path="payroll/payout" element={<Guard permission="admin.payroll.manage"><AdminPayoutPage /></Guard>} />

      <Route path="assets" element={<Guard permission="admin.assets.manage"><AdminAssetsPage /></Guard>} />

      <Route path="documents" element={<Guard permission="admin.documents.manage"><AdminDocumentsPage /></Guard>} />
      <Route path="alumni" element={<Guard permission="admin.documents.manage"><AdminAlumniPage /></Guard>} />

      <Route path="reports" element={<Guard permission="admin.reports.read"><AdminReportsPage /></Guard>} />
      <Route path="workflows" element={<Guard permission="admin.reports.read"><AdminWorkflowsPage /></Guard>} />

      <Route path="roles" element={<Guard permission="rbac.assign"><AdminRolesPage /></Guard>} />
      <Route path="audit" element={<Guard permission="audit.read"><AdminAuditPage /></Guard>} />

      <Route path="notifications" element={<AdminNotificationsPage />} />
      <Route path="settings" element={<AdminSettingsPage />} />
      <Route path="jobs" element={<AdminJobsPage />} />
    </Route>
  );
}
