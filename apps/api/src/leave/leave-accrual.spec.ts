import {
  carryForward,
  creditWithinMax,
  dueAccruals,
  eligibleStartIndex,
  resolvePolicy,
  scheduledAccruals,
  type PolicyCandidate,
} from './leave-accrual';

const CYCLE = '2026-04-01';
const sum = (rows: Array<{ days: number }>) => rows.reduce((total, row) => total + row.days, 0);

describe('scheduled accruals', () => {
  it('credits an upfront rule once for the year', () => {
    const rows = scheduledAccruals({ annualDays: 12, accrual: 'UPFRONT' }, CYCLE, 0);
    expect(rows).toEqual([{ periodKey: 'Y2026', monthIndex: 0, days: 12 }]);
  });

  it('spreads a monthly rule over twelve months and adds up to the annual days', () => {
    const rows = scheduledAccruals({ annualDays: 18, accrual: 'MONTHLY' }, CYCLE, 0);
    expect(rows).toHaveLength(12);
    expect(rows[0].periodKey).toBe('M2026-04');
    expect(rows[11].periodKey).toBe('M2027-03');
    expect(sum(rows)).toBe(18);
  });

  it('keeps awkward monthly totals in half-day steps', () => {
    const rows = scheduledAccruals({ annualDays: 10, accrual: 'MONTHLY' }, CYCLE, 0);
    expect(sum(rows)).toBe(10);
    for (const row of rows) expect(row.days * 2).toBe(Math.round(row.days * 2));
  });

  it('credits a quarterly rule four times', () => {
    const rows = scheduledAccruals({ annualDays: 12, accrual: 'QUARTERLY' }, CYCLE, 0);
    expect(rows.map((row) => row.periodKey)).toEqual(['Q2026-04', 'Q2026-07', 'Q2026-10', 'Q2027-01']);
    expect(sum(rows)).toBe(12);
  });

  it('prorates a joiner and credits nothing after the year ends', () => {
    const rows = scheduledAccruals({ annualDays: 12, accrual: 'UPFRONT' }, CYCLE, 6);
    expect(sum(rows)).toBe(6);
    expect(scheduledAccruals({ annualDays: 12, accrual: 'MONTHLY' }, CYCLE, 12)).toEqual([]);
    expect(scheduledAccruals({ annualDays: 0, accrual: 'MONTHLY' }, CYCLE, 0)).toEqual([]);
  });

  it('only returns credits that are already due', () => {
    const rows = scheduledAccruals({ annualDays: 12, accrual: 'MONTHLY' }, CYCLE, 0);
    expect(dueAccruals(rows, 8)).toHaveLength(9);
    expect(sum(dueAccruals(rows, 8))).toBe(9);
  });

  it('produces the same keys on every run so a second run adds nothing new', () => {
    const first = scheduledAccruals({ annualDays: 18, accrual: 'MONTHLY' }, CYCLE, 0);
    const second = scheduledAccruals({ annualDays: 18, accrual: 'MONTHLY' }, CYCLE, 0);
    expect(second.map((row) => row.periodKey)).toEqual(first.map((row) => row.periodKey));
    expect(new Set(first.map((row) => row.periodKey)).size).toBe(first.length);
  });
});

describe('joiner proration', () => {
  it('counts the joining month when the joiner starts on or before the 15th', () => {
    expect(eligibleStartIndex(CYCLE, '2026-08-15', true)).toBe(4);
  });

  it('starts from the next month for a joiner after the 15th', () => {
    expect(eligibleStartIndex(CYCLE, '2026-08-16', true)).toBe(5);
  });

  it('gives a full year to someone who joined earlier, or when proration is off', () => {
    expect(eligibleStartIndex(CYCLE, '2020-01-10', true)).toBe(0);
    expect(eligibleStartIndex(CYCLE, '2026-08-20', false)).toBe(0);
    expect(eligibleStartIndex(CYCLE, null, true)).toBe(0);
  });

  it('gives nothing to someone who joins after the leave year', () => {
    expect(eligibleStartIndex(CYCLE, '2027-05-02', true)).toBe(12);
  });
});

describe('carry forward and caps', () => {
  it('carries forward up to the cap and lapses the rest', () => {
    expect(carryForward(14, 10)).toEqual({ carried: 10, lapsed: 4 });
    expect(carryForward(6, 10)).toEqual({ carried: 6, lapsed: 0 });
  });

  it('lapses everything when nothing may carry forward', () => {
    expect(carryForward(7.5, 0)).toEqual({ carried: 0, lapsed: 7.5 });
  });

  it('carries everything when the cap is unlimited', () => {
    expect(carryForward(22, null)).toEqual({ carried: 22, lapsed: 0 });
  });

  it('never carries a negative balance', () => {
    expect(carryForward(-3, 10)).toEqual({ carried: 0, lapsed: 0 });
  });

  it('limits a credit to the maximum balance', () => {
    expect(creditWithinMax(5, 28, 30)).toBe(2);
    expect(creditWithinMax(5, 30, 30)).toBe(0);
    expect(creditWithinMax(5, 10, null)).toBe(5);
  });
});

describe('policy resolution', () => {
  const facts = {
    gradeId: 'g1',
    levelId: 'l1',
    employmentTypeId: 'e1',
    locationId: 'loc1',
    departmentId: 'd1',
  };
  const blank = { gradeId: null, levelId: null, employmentTypeId: null, locationId: null, departmentId: null };
  const policy = (id: string, extra: Partial<PolicyCandidate>): PolicyCandidate => ({
    id,
    isDefault: false,
    active: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    ...blank,
    ...extra,
  });

  it('falls back to the default policy when nothing matches', () => {
    const policies = [policy('default', { isDefault: true }), policy('other', { gradeId: 'g9' })];
    expect(resolvePolicy(policies, facts)?.id).toBe('default');
  });

  it('prefers the policy with more matching filters', () => {
    const policies = [
      policy('default', { isDefault: true }),
      policy('grade', { gradeId: 'g1' }),
      policy('grade-dept', { gradeId: 'g1', departmentId: 'd1' }),
    ];
    expect(resolvePolicy(policies, facts)?.id).toBe('grade-dept');
  });

  it('requires every filter on a policy to match', () => {
    const policies = [
      policy('default', { isDefault: true }),
      policy('partial', { gradeId: 'g1', departmentId: 'd9' }),
    ];
    expect(resolvePolicy(policies, facts)?.id).toBe('default');
  });

  it('breaks ties with the older policy and ignores inactive ones', () => {
    const policies = [
      policy('default', { isDefault: true }),
      policy('newer', { gradeId: 'g1', createdAt: new Date('2026-06-01T00:00:00Z') }),
      policy('older', { levelId: 'l1', createdAt: new Date('2026-02-01T00:00:00Z') }),
      policy('off', { gradeId: 'g1', departmentId: 'd1', active: false }),
    ];
    expect(resolvePolicy(policies, facts)?.id).toBe('older');
  });

  it('returns nothing when there is no default and no match', () => {
    expect(resolvePolicy([policy('grade', { gradeId: 'g9' })], facts)).toBeNull();
  });
});
