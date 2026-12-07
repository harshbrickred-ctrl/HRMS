import {
  ADMIN_ROLES,
  FINANCE_ROLES,
  HR_ROLES,
  isEssExcluded,
  LEADERSHIP_ROLES,
  MANAGER_ROLES,
  userHasAnyRole,
} from '../workspace/roleCatalog';

export type NavIconId =
  | 'home'
  | 'leave'
  | 'attendance'
  | 'people'
  | 'myTeam'
  | 'documents'
  | 'profile'
  | 'permissions'
  | 'salary'
  | 'notifications'
  | 'bulletin'
  | 'helpdesk'
  | 'assets'
  | 'overview'
  | 'inbox'
  | 'teamLeave'
  | 'teamAttendance'
  | 'teamDirectory'
  | 'employees'
  | 'organization'
  | 'leaveAdmin'
  | 'attendanceAdmin'
  | 'hrDocuments'
  | 'workflows'
  | 'reports'
  | 'migration'
  | 'roles'
  | 'audit'
  | 'adminNotifications'
  | 'settings'
  | 'jobs'
  | 'leadership'
  | 'leadershipReports';

export type NavItem = {
  to: string;
  label: string;
  icon: NavIconId;
  end?: boolean;
};

export type NavSectionId =
  | 'overview'
  | 'time'
  | 'pay'
  | 'workplace'
  | 'employee-appraisal'
  | 'admin-appraisals'
  | 'account'
  | 'support'
  | 'it-assets'
  | 'team-approvals'
  | 'team-time'
  | 'team-directory'
  | 'hr-people'
  | 'hr-time'
  | 'hr-programs'
  | 'admin-insight'
  | 'admin-workforce'
  | 'admin-time'
  | 'admin-payroll'
  | 'admin-programs'
  | 'admin-assets'
  | 'admin-access'
  | 'admin-platform'
  | 'leadership'
  | 'management-appraisals'
  | 'finance';

export type NavEmphasis = 'subtle' | 'clear';

export type NavSection = {
  id: NavSectionId;
  label: string;
  emphasis: NavEmphasis;
  /**
   * Empty = ESS / "Me" sections for employee personas.
   * Hidden for Admin and Leadership (org-governance; see `isEssExcluded`).
   */
  roles: string[];
  items: NavItem[];
};

const NAV_SECTIONS: NavSection[] = [
  {
    id: 'overview',
    label: 'Overview',
    emphasis: 'subtle',
    roles: [],
    items: [{ to: '/ess', label: 'Home', icon: 'home', end: true }],
  },
  {
    id: 'time',
    label: 'Time',
    emphasis: 'subtle',
    roles: [],
    items: [
      { to: '/ess/attendance', label: 'Attendance', icon: 'attendance' },
      { to: '/ess/leave', label: 'Leave', icon: 'leave' },
    ],
  },
  {
    id: 'pay',
    label: 'Pay',
    emphasis: 'subtle',
    roles: [],
    items: [
      { to: '/ess/salary', label: 'My Payout', icon: 'salary' },
      { to: '/ess/reimbursements', label: 'Reimbursement', icon: 'documents' },
    ],
  },
  {
    id: 'workplace',
    label: 'Workplace',
    emphasis: 'subtle',
    roles: [],
    items: [
      { to: '/ess/bulletin', label: 'Bulletin', icon: 'bulletin' },
      { to: '/ess/documents', label: 'My Document', icon: 'documents' },
      { to: '/ess/assets', label: 'My Assets', icon: 'assets' },
      { to: '/ess/people', label: 'People', icon: 'people' },
      { to: '/ess/team', label: 'My Team', icon: 'myTeam' },
    ],
  },
  {
    id: 'employee-appraisal',
    label: 'Performance',
    emphasis: 'subtle',
    roles: ['EMPLOYEE', 'MANAGER', 'HR_EXEC', 'HR_HEAD'],
    items: [{ to: '/ess/appraisals', label: 'My Appraisal', icon: 'overview' }],
  },
  {
    id: 'admin-appraisals',
    label: 'Performance',
    emphasis: 'clear',
    roles: ['SECURITY_ADMIN'],
    items: [{ to: '/admin/appraisals', label: 'Appraisals', icon: 'workflows' }],
  },
  {
    id: 'account',
    label: 'Account',
    emphasis: 'subtle',
    roles: [],
    items: [
      { to: '/ess/profile', label: 'Profile', icon: 'profile' },
      { to: '/ess/permissions', label: 'My permissions', icon: 'permissions' },
      { to: '/ess/notifications', label: 'Notifications', icon: 'notifications' },
      { to: '/ess/settings', label: 'Settings', icon: 'settings' },
    ],
  },
  {
    id: 'support',
    label: 'Support',
    emphasis: 'subtle',
    roles: [],
    items: [{ to: '/ess/helpdesk', label: 'Helpdesk', icon: 'helpdesk' }],
  },
  {
    id: 'team-approvals',
    label: 'Approvals',
    emphasis: 'clear',
    roles: [...MANAGER_ROLES],
    items: [
      { to: '/manager', label: 'Overview', icon: 'overview', end: true },
      { to: '/manager/inbox', label: 'Inbox', icon: 'inbox' },
      { to: '/manager/appraisals', label: 'Team Appraisals', icon: 'workflows' },
    ],
  },
  {
    id: 'team-time',
    label: 'Time',
    emphasis: 'clear',
    roles: [...MANAGER_ROLES],
    items: [
      { to: '/manager/team-leave', label: 'Team Leave', icon: 'teamLeave' },
      {
        to: '/manager/team-attendance',
        label: 'Team Attendance',
        icon: 'teamAttendance',
      },
    ],
  },
  {
    id: 'team-directory',
    label: 'Directory',
    emphasis: 'clear',
    roles: [...MANAGER_ROLES],
    items: [
      {
        to: '/manager/directory',
        label: 'Team Directory',
        icon: 'teamDirectory',
      },
    ],
  },
  {
    id: 'hr-people',
    label: 'People',
    emphasis: 'clear',
    roles: [...HR_ROLES],
    items: [
      { to: '/hr', label: 'Overview', icon: 'overview', end: true },
      { to: '/hr/employees', label: 'Employees', icon: 'employees' },
      { to: '/hr/salary', label: 'Salary', icon: 'salary' },
      { to: '/hr/organization', label: 'Organization', icon: 'organization' },
      { to: '/hr/directory', label: 'Team Directory', icon: 'teamDirectory' },
    ],
  },
  {
    id: 'hr-time',
    label: 'Time',
    emphasis: 'clear',
    roles: [...HR_ROLES],
    items: [
      { to: '/hr/leave', label: 'Leave', icon: 'leaveAdmin' },
      {
        to: '/hr/attendance',
        label: 'Attendance Admin',
        icon: 'attendanceAdmin',
      },
    ],
  },
  {
    id: 'hr-programs',
    label: 'Programs',
    emphasis: 'clear',
    roles: [...HR_ROLES],
    items: [
      { to: '/hr/bulletin', label: 'Bulletin', icon: 'bulletin' },
      { to: '/hr/documents', label: 'Document Center', icon: 'hrDocuments' },
      { to: '/hr/tax', label: 'Tax reviews', icon: 'salary' },
      { to: '/hr/workflows', label: 'Workflows', icon: 'workflows' },
      { to: '/hr/alumni', label: 'Alumni', icon: 'people' },
      { to: '/hr/appraisals', label: 'Appraisal Reviews', icon: 'workflows' },
      { to: '/admin/appraisals', label: 'Appraisal Overview', icon: 'reports' },
      { to: '/hr/appraisal-cycles', label: 'Appraisal Cycles', icon: 'reports' },
    ],
  },
  {
    id: 'finance',
    label: 'Finance',
    emphasis: 'clear',
    roles: [...FINANCE_ROLES],
    items: [
      { to: '/finance/payout', label: 'Payout', icon: 'salary' },
      { to: '/hr/documents', label: 'Payslips & documents', icon: 'hrDocuments' },
      { to: '/exec/reports', label: 'Cost reports', icon: 'reports' },
    ],
  },
  // Admin portal: every item is an /admin route owned by the admin role.
  {
    id: 'admin-insight',
    label: 'Overview',
    emphasis: 'clear',
    roles: [...ADMIN_ROLES],
    items: [
      { to: '/admin', label: 'Overview', icon: 'overview', end: true },
      { to: '/admin/reports', label: 'Reports', icon: 'reports' },
      { to: '/admin/workflows', label: 'Workflows', icon: 'workflows' },
    ],
  },
  {
    id: 'admin-workforce',
    label: 'Workforce',
    emphasis: 'clear',
    roles: [...ADMIN_ROLES],
    items: [
      { to: '/admin/employees', label: 'Employees', icon: 'employees' },
      { to: '/admin/organization', label: 'Organization', icon: 'organization' },
      { to: '/admin/directory', label: 'Team Directory', icon: 'teamDirectory' },
    ],
  },
  {
    id: 'admin-time',
    label: 'Time',
    emphasis: 'clear',
    roles: [...ADMIN_ROLES],
    items: [
      { to: '/admin/leave', label: 'Leave', icon: 'leaveAdmin' },
      { to: '/admin/attendance', label: 'Attendance', icon: 'attendanceAdmin' },
    ],
  },
  {
    id: 'admin-payroll',
    label: 'Payroll',
    emphasis: 'clear',
    roles: [...ADMIN_ROLES],
    items: [
      { to: '/admin/payroll', label: 'Payroll', icon: 'salary', end: true },
      { to: '/admin/payroll/payout', label: 'Payout', icon: 'salary' },
    ],
  },
  {
    id: 'admin-programs',
    label: 'Programs',
    emphasis: 'clear',
    roles: [...ADMIN_ROLES],
    items: [
      { to: '/admin/documents', label: 'Documents', icon: 'hrDocuments' },
      { to: '/admin/alumni', label: 'Alumni', icon: 'people' },
    ],
  },
  {
    id: 'admin-assets',
    label: 'Assets',
    emphasis: 'clear',
    roles: [...ADMIN_ROLES],
    items: [{ to: '/admin/assets', label: 'Assets', icon: 'assets' }],
  },
  {
    id: 'admin-access',
    label: 'Access',
    emphasis: 'clear',
    roles: [...ADMIN_ROLES],
    items: [
      { to: '/admin/roles', label: 'Users & Roles', icon: 'roles' },
      { to: '/admin/audit', label: 'Audit log', icon: 'audit' },
    ],
  },
  {
    id: 'admin-platform',
    label: 'Platform',
    emphasis: 'clear',
    roles: [...ADMIN_ROLES],
    items: [
      { to: '/admin/notifications', label: 'Notifications', icon: 'adminNotifications' },
      { to: '/admin/settings', label: 'System settings', icon: 'settings' },
      { to: '/admin/jobs', label: 'Jobs', icon: 'jobs' },
    ],
  },  {
    id: 'it-assets',
    label: 'Assets',
    emphasis: 'clear',
    roles: ['IT_ADMIN', 'HR_HEAD'],
    items: [
      { to: '/it/assets', label: 'Asset register', icon: 'assets', end: true },
      { to: '/it/requests', label: 'Requests and approvals', icon: 'inbox' },
      { to: '/it/allocate', label: 'Issue and return', icon: 'employees' },
      { to: '/it/maintenance', label: 'Maintenance and warranty', icon: 'jobs' },
      { to: '/it/reports', label: 'Asset reports', icon: 'reports' },
      { to: '/it/categories', label: 'Asset categories', icon: 'workflows' },
      { to: '/it/approvers', label: 'Request approvers', icon: 'roles' },
    ],
  },
  {
    id: 'leadership',
    label: 'Leadership',
    emphasis: 'clear',
    roles: [...LEADERSHIP_ROLES],
    items: [
      { to: '/exec', label: 'Overview', icon: 'leadership', end: true },
      {
        to: '/exec/reports',
        label: 'Reports',
        icon: 'leadershipReports',
      },
    ],
  },
  {
    id: 'management-appraisals',
    label: 'Management',
    emphasis: 'clear',
    roles: ['MANAGEMENT_APPROVER'],
    items: [{ to: '/management/appraisals', label: 'Final Appraisals', icon: 'leadership' }],
  },
];

/** Asset pages reached from tabs and links rather than the sidebar. */
const IT_SUBPAGE_TITLES: Record<string, string> = {
  '/it/return': 'Issue and return',
  '/it/transfer': 'Issue and return',
  '/it/employee-assets': 'Issue and return',
  '/it/tickets': 'Asset tickets',
};

function canAccessSection(
  section: NavSection,
  userRoles: string[] | undefined,
): boolean {
  // ESS / Me sections (empty roles) — employees only; Leadership excluded.
  if (section.roles.length === 0) {
    return !isEssExcluded(userRoles);
  }
  // Match RoleOutlet: only sections whose roles the user actually holds.
  return userHasAnyRole(userRoles, section.roles);
}

export function navSectionsForUser(
  userRoles: string[] | undefined,
): NavSection[] {
  return NAV_SECTIONS.filter((s) => canAccessSection(s, userRoles));
}

export function allNavItems(sections: NavSection[]): NavItem[] {
  return sections.flatMap((s) => s.items);
}

export function titleForPath(
  pathname: string,
  sections: NavSection[],
): string {
  const items = allNavItems(sections);
  const exact = items.find((i) => i.to === pathname);
  const inSection = items.some((i) => i.to.startsWith('/it/')) ? IT_SUBPAGE_TITLES[pathname] : undefined;
  if (!exact && inSection) return inSection;
  if (exact) return exact.label;
  const prefix = [...items]
    .filter((i) => pathname.startsWith(i.to) && i.to !== '/ess')
    .sort((a, b) => b.to.length - a.to.length)[0];
  return prefix?.label ?? 'PeopleOS';
}

export const SIDEBAR_COLLAPSED_KEY = 'peopleos-sidebar-collapsed';

export function readSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeSidebarCollapsed(collapsed: boolean) {
  try {
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0');
  } catch {
    /* ignore */
  }
}
