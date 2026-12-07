import { monthIndexInCycle, monthKeyAt } from './leave-cycle';

export type AccrualMode = 'UPFRONT' | 'MONTHLY' | 'QUARTERLY';

export type RuleInput = {
  annualDays: number;
  accrual: AccrualMode;
  prorateJoiners: boolean;
  /** null = unlimited, 0 = nothing carries forward. */
  carryForwardCap: number | null;
  maxBalance: number | null;
};

export type ScheduledAccrual = {
  periodKey: string;
  /** Month of the cycle (0 to 11) in which this credit becomes due. */
  monthIndex: number;
  days: number;
};

export function roundHalf(value: number) {
  return Math.round(value * 2) / 2;
}

/**
 * First month of the cycle (0 to 12) in which a person earns leave.
 * 12 means they join after the cycle, so nothing is due yet.
 */
export function eligibleStartIndex(
  cycleStart: string,
  joinDate: string | null,
  prorateJoiners: boolean,
) {
  if (!joinDate || !prorateJoiners) return 0;
  const index = monthIndexInCycle(cycleStart, joinDate);
  if (index < 0) return 0;
  if (index > 11) return 12;
  const day = Number(joinDate.slice(8, 10));
  return day > 15 ? Math.min(12, index + 1) : index;
}

/** Every credit a rule schedules for one cycle, whether or not it is due yet. */
export function scheduledAccruals(
  rule: Pick<RuleInput, 'annualDays' | 'accrual'>,
  cycleStart: string,
  eligibleStart: number,
): ScheduledAccrual[] {
  const annual = Math.max(0, rule.annualDays);
  if (annual <= 0 || eligibleStart >= 12) return [];
  const entries: ScheduledAccrual[] = [];

  if (rule.accrual === 'UPFRONT') {
    const days = roundHalf((annual * (12 - eligibleStart)) / 12);
    if (days > 0) {
      entries.push({
        periodKey: `Y${cycleStart.slice(0, 4)}`,
        monthIndex: eligibleStart,
        days,
      });
    }
    return entries;
  }

  if (rule.accrual === 'MONTHLY') {
    for (let month = eligibleStart; month < 12; month += 1) {
      const step = month - eligibleStart;
      const days = roundHalf((annual * (step + 1)) / 12) - roundHalf((annual * step) / 12);
      if (days > 0) {
        entries.push({ periodKey: `M${monthKeyAt(cycleStart, month)}`, monthIndex: month, days });
      }
    }
    return entries;
  }

  for (const quarter of [0, 3, 6, 9]) {
    let eligibleMonths = 0;
    for (let month = quarter; month < quarter + 3; month += 1) {
      if (month >= eligibleStart) eligibleMonths += 1;
    }
    if (eligibleMonths === 0) continue;
    const days = roundHalf(((annual / 4) * eligibleMonths) / 3);
    if (days > 0) {
      entries.push({
        periodKey: `Q${monthKeyAt(cycleStart, quarter)}`,
        monthIndex: Math.max(quarter, eligibleStart),
        days,
      });
    }
  }
  return entries;
}

export function dueAccruals(entries: ScheduledAccrual[], currentMonthIndex: number) {
  return entries.filter((entry) => entry.monthIndex <= currentMonthIndex);
}

/** How much of a closing balance moves into the next year, and how much lapses. */
export function carryForward(closing: number, cap: number | null) {
  const available = Math.max(0, roundHalf(closing));
  const carried = cap == null ? available : Math.min(available, Math.max(0, roundHalf(cap)));
  return { carried, lapsed: roundHalf(available - carried) };
}

/** Credit that fits under an optional maximum balance. */
export function creditWithinMax(days: number, currentEntitled: number, maxBalance: number | null) {
  if (maxBalance == null) return days;
  return Math.max(0, Math.min(days, roundHalf(maxBalance - currentEntitled)));
}

export type PolicyFilterFacts = {
  gradeId: string | null;
  levelId: string | null;
  employmentTypeId: string | null;
  locationId: string | null;
  departmentId: string | null;
};

export type PolicyCandidate = PolicyFilterFacts & {
  id: string;
  isDefault: boolean;
  active: boolean;
  createdAt: Date;
};

const FILTER_KEYS: Array<keyof PolicyFilterFacts> = [
  'gradeId',
  'levelId',
  'employmentTypeId',
  'locationId',
  'departmentId',
];

/**
 * The most specific active policy whose filters all match the person wins.
 * Ties go to the older policy. The default policy applies when nothing else matches.
 */
export function resolvePolicy<T extends PolicyCandidate>(policies: T[], facts: PolicyFilterFacts): T | null {
  let best: { policy: T; score: number } | null = null;
  for (const policy of policies) {
    if (!policy.active || policy.isDefault) continue;
    const filters = FILTER_KEYS.filter((key) => policy[key] != null);
    if (filters.length === 0) continue;
    if (!filters.every((key) => policy[key] === facts[key])) continue;
    const score = filters.length;
    if (
      !best ||
      score > best.score ||
      (score === best.score && policy.createdAt.getTime() < best.policy.createdAt.getTime())
    ) {
      best = { policy, score };
    }
  }
  if (best) return best.policy;
  return policies.find((policy) => policy.active && policy.isDefault) ?? null;
}
