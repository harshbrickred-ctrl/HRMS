import { PERMISSIONS, permissionsForRoleCode } from './role-matrix';

const codes = new Set(PERMISSIONS.map((permission) => permission.code));

describe('role matrix', () => {
  it('only references declared permissions', () => {
    for (const role of ['EMP', 'MGR', 'HRA', 'HRH', 'HRBP', 'PAY', 'FIN', 'ITA', 'SYS', 'ADM', 'EXEC']) {
      for (const code of permissionsForRoleCode(role)) {
        expect(codes.has(code)).toBe(true);
      }
    }
  });

  it('keeps the HR officer permissions that HR pages rely on', () => {
    const hr = permissionsForRoleCode('HRA');
    expect(hr).toEqual(expect.arrayContaining(['hr.manage', 'leave.manage', 'attendance.manage']));
    expect(hr).not.toContain('rbac.assign');
    expect(hr.some((code) => code.startsWith('admin.'))).toBe(false);
  });

  it('never gives a non-admin role an admin.* permission', () => {
    for (const role of ['EMP', 'MGR', 'HRA', 'HRH', 'HRBP', 'PAY', 'FIN', 'ITA', 'ADM', 'EXEC', 'LEG', 'AUD']) {
      expect(permissionsForRoleCode(role).filter((code) => code.startsWith('admin.'))).toEqual([]);
    }
  });

  it('aliases SECURITY_ADMIN to the SYS permission set', () => {
    expect(permissionsForRoleCode('SECURITY_ADMIN')).toEqual(permissionsForRoleCode('SYS'));
  });
});
