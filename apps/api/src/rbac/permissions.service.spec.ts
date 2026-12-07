import { PermissionsService } from './permissions.service';
import { permissionsForRoleCode } from './role-matrix';

function serviceFor(roleCodes: string[]) {
  const prisma = {
    userRole: {
      findMany: jest
        .fn()
        .mockResolvedValue(roleCodes.map((code) => ({ role: { code, permissions: [] } }))),
    },
  };
  return new PermissionsService(prisma as never);
}

describe('PermissionsService', () => {
  it('unions permission codes across roles', async () => {
    const effective = await serviceFor(['MGR', 'EMP']).getEffectivePermissions('u1');
    const expected = [
      ...new Set([...permissionsForRoleCode('MGR'), ...permissionsForRoleCode('EMP')]),
    ].sort();
    expect(effective).toEqual(expected);
    expect(effective).toContain('leave.approve');
    expect(effective).toContain('leave.self');
  });

  it('userHasAllPermissions requires every code', async () => {
    const service = serviceFor(['MGR']);
    await expect(service.userHasAllPermissions('u1', ['leave.approve'])).resolves.toBe(true);
    await expect(
      service.userHasAllPermissions('u1', ['leave.approve', 'rbac.assign']),
    ).resolves.toBe(false);
  });

  it('grants the role matrix when the database links are empty', async () => {
    await expect(serviceFor(['EMPLOYEE']).getEffectivePermissions('u1')).resolves.toEqual([
      'assets.self',
      'attendance.self',
      'helpdesk.self',
      'leave.self',
      'payslip.self',
    ]);
  });
});
