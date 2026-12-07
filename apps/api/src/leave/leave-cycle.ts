import { addDays } from '../attendance/clock';

/** Leave year helpers. A cycle is identified by the ISO date of its first day (YYYY-MM-01). */

function pad(value: number) {
  return String(value).padStart(2, '0');
}

export function normalizeStartMonth(value: number | null | undefined) {
  const month = Math.trunc(Number(value));
  return month >= 1 && month <= 12 ? month : 4;
}

/** First day of the leave year that contains `iso`. */
export function cycleStartFor(iso: string, startMonth: number) {
  const month = normalizeStartMonth(startMonth);
  const [year, current] = iso.split('-').map(Number);
  const cycleYear = current >= month ? year : year - 1;
  return `${cycleYear}-${pad(month)}-01`;
}

export function nextCycleStart(cycleStart: string) {
  const [year, month] = cycleStart.split('-').map(Number);
  return `${year + 1}-${pad(month)}-01`;
}

export function previousCycleStart(cycleStart: string) {
  const [year, month] = cycleStart.split('-').map(Number);
  return `${year - 1}-${pad(month)}-01`;
}

/** Last day of the leave year that starts on `cycleStart`. */
export function cycleEndFor(cycleStart: string) {
  return addDays(nextCycleStart(cycleStart), -1);
}

/** Months from the cycle start to the month containing `iso` (0 to 11 inside the cycle). */
export function monthIndexInCycle(cycleStart: string, iso: string) {
  const [startYear, startMonth] = cycleStart.split('-').map(Number);
  const [year, month] = iso.split('-').map(Number);
  return (year - startYear) * 12 + (month - startMonth);
}

/** Calendar month (YYYY-MM) of the n-th month of a cycle. */
export function monthKeyAt(cycleStart: string, index: number) {
  const [startYear, startMonth] = cycleStart.split('-').map(Number);
  const zero = startMonth - 1 + index;
  const year = startYear + Math.floor(zero / 12);
  const month = (((zero % 12) + 12) % 12) + 1;
  return `${year}-${pad(month)}`;
}

/** Human label for a cycle, for example "Apr 2026 - Mar 2027" or "2026". */
export function cycleLabel(cycleStart: string) {
  const [year, month] = cycleStart.split('-').map(Number);
  if (month === 1) return String(year);
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const endMonth = month === 1 ? 12 : month - 1;
  return `${names[month - 1]} ${year} - ${names[endMonth - 1]} ${year + 1}`;
}
