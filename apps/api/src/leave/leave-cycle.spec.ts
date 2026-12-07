import {
  cycleEndFor,
  cycleLabel,
  cycleStartFor,
  monthIndexInCycle,
  monthKeyAt,
  nextCycleStart,
  normalizeStartMonth,
  previousCycleStart,
} from './leave-cycle';

describe('leave year (April start)', () => {
  it('puts January to March in the leave year that began the April before', () => {
    expect(cycleStartFor('2027-03-31', 4)).toBe('2026-04-01');
    expect(cycleStartFor('2027-01-01', 4)).toBe('2026-04-01');
  });

  it('starts a new leave year on 1 April', () => {
    expect(cycleStartFor('2026-03-31', 4)).toBe('2025-04-01');
    expect(cycleStartFor('2026-04-01', 4)).toBe('2026-04-01');
    expect(cycleStartFor('2026-12-03', 4)).toBe('2026-04-01');
  });

  it('works for a calendar-year setup', () => {
    expect(cycleStartFor('2026-12-31', 1)).toBe('2026-01-01');
    expect(cycleEndFor('2026-01-01')).toBe('2026-12-31');
    expect(cycleLabel('2026-01-01')).toBe('2026');
  });

  it('ends one day before the next year starts', () => {
    expect(cycleEndFor('2026-04-01')).toBe('2027-03-31');
    expect(nextCycleStart('2026-04-01')).toBe('2027-04-01');
    expect(previousCycleStart('2026-04-01')).toBe('2025-04-01');
  });

  it('labels the year and indexes its months', () => {
    expect(cycleLabel('2026-04-01')).toBe('Apr 2026 - Mar 2027');
    expect(monthIndexInCycle('2026-04-01', '2026-04-15')).toBe(0);
    expect(monthIndexInCycle('2026-04-01', '2027-03-31')).toBe(11);
    expect(monthIndexInCycle('2026-04-01', '2027-04-01')).toBe(12);
    expect(monthKeyAt('2026-04-01', 0)).toBe('2026-04');
    expect(monthKeyAt('2026-04-01', 9)).toBe('2027-01');
  });

  it('falls back to April for an invalid month', () => {
    expect(normalizeStartMonth(0)).toBe(4);
    expect(normalizeStartMonth(13)).toBe(4);
    expect(normalizeStartMonth(undefined)).toBe(4);
    expect(normalizeStartMonth(7)).toBe(7);
  });
});
