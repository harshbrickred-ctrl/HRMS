import type { LeaveAccrualMode, PrismaClient } from '@prisma/client';

/**
 * Starting leave setup for a new tenant. This is seed data only: once a tenant exists, leave
 * types and policies are managed in Leave Admin and nothing at runtime reads this list.
 * The `leave_admin` migration creates the same defaults for tenants that already existed.
 */
export const DEFAULT_LEAVE_TYPES = [
  { code: 'CL', name: 'Casual Leave', description: 'Short-notice personal leave.', pastDays: 0, futureDays: null, sandwichRule: false },
  { code: 'SL', name: 'Sick Leave', description: 'Leave taken for illness.', pastDays: null, futureDays: 0, sandwichRule: false },
  { code: 'EL', name: 'Earned Leave or Planned Leave', description: 'Planned leave earned through the year.', pastDays: 0, futureDays: null, sandwichRule: true },
  { code: 'CO', name: 'Comp-off', description: 'Time off earned from extra work.', pastDays: 0, futureDays: null, sandwichRule: false },
  { code: 'WFH', name: 'Work From Home', description: 'Remote days counted on this balance.', pastDays: 0, futureDays: null, sandwichRule: false },
  { code: 'OBH', name: 'Optional - Birthday Holiday', description: 'Optional - Birthday Holiday.', pastDays: 0, futureDays: null, sandwichRule: false },
  { code: 'LOP', name: 'Loss of Pay', description: 'Unpaid. It does not reduce another balance.', pastDays: 0, futureDays: null, sandwichRule: false, isPaid: false, usesBalance: false },
] as const;

export const DEFAULT_POLICY_RULES: Array<{
  code: string;
  annualDays: number;
  accrual: LeaveAccrualMode;
  carryForwardCap: number | null;
}> = [
  { code: 'CL', annualDays: 12, accrual: 'UPFRONT', carryForwardCap: 0 },
  { code: 'SL', annualDays: 10, accrual: 'UPFRONT', carryForwardCap: 0 },
  { code: 'EL', annualDays: 18, accrual: 'MONTHLY', carryForwardCap: 10 },
  { code: 'CO', annualDays: 0, accrual: 'UPFRONT', carryForwardCap: 0 },
  { code: 'WFH', annualDays: 12, accrual: 'UPFRONT', carryForwardCap: 0 },
  { code: 'OBH', annualDays: 1, accrual: 'UPFRONT', carryForwardCap: 0 },
];

/** Creates the leave year setting, default types and default policy when they are missing. */
export async function ensureLeaveDefaults(db: PrismaClient, tenantId: string) {
  await db.leaveSetting.upsert({
    where: { tenantId },
    update: {},
    create: { tenantId, leaveYearStartMonth: 4 },
  });
  const typeIds = new Map<string, string>();
  let sortOrder = 0;
  for (const item of DEFAULT_LEAVE_TYPES) {
    sortOrder += 1;
    const type = await db.leaveType.upsert({
      where: { tenantId_code: { tenantId, code: item.code } },
      update: {},
      create: {
        tenantId,
        code: item.code,
        name: item.name,
        description: item.description,
        pastDays: item.pastDays,
        futureDays: item.futureDays,
        sandwichRule: item.sandwichRule,
        isPaid: 'isPaid' in item ? item.isPaid : true,
        usesBalance: 'usesBalance' in item ? item.usesBalance : true,
        sortOrder,
      },
    });
    typeIds.set(item.code, type.id);
  }
  let policy = await db.leavePolicy.findFirst({ where: { tenantId, isDefault: true } });
  if (!policy) {
    policy = await db.leavePolicy.create({
      data: {
        tenantId,
        name: 'Default policy',
        description: 'Applies to everyone without a more specific policy.',
        isDefault: true,
      },
    });
  }
  const existing = await db.leavePolicyRule.count({ where: { policyId: policy.id } });
  if (existing === 0) {
    for (const rule of DEFAULT_POLICY_RULES) {
      const leaveTypeId = typeIds.get(rule.code);
      if (!leaveTypeId) continue;
      await db.leavePolicyRule.create({
        data: {
          policyId: policy.id,
          leaveTypeId,
          annualDays: rule.annualDays,
          accrual: rule.accrual,
          prorateJoiners: true,
          carryForwardCap: rule.carryForwardCap,
        },
      });
    }
  }
  return typeIds;
}
