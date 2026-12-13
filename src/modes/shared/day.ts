/** UTC days: the Daily Kata's calendar and the date stamped on Gauntlet runs. */
export const DAY_MS = 86_400_000;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Days since 1970-01-01 in UTC: the same number everywhere on Earth at the same moment. */
export const utcDay = (d: Date): number => Math.floor(d.getTime() / DAY_MS);

/** "2026-12-12" for a UTC day number. */
export const isoDay = (day: number): string => new Date(day * DAY_MS).toISOString().slice(0, 10);

/** "12 Dec" */
export function shortDate(day: number): string {
  const d = new Date(day * DAY_MS);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "Saturday 12 Dec" */
export const longDate = (day: number): string => `${WEEKDAYS[new Date(day * DAY_MS).getUTCDay()]} ${shortDate(day)}`;

/** "Sat" */
export const weekdayShort = (day: number): string => WEEKDAYS[new Date(day * DAY_MS).getUTCDay()].slice(0, 3);

/** Weeks run Monday to Sunday (UTC); day 0, 1 January 1970, was a Thursday. */
export const weekOf = (day: number): number => Math.floor((day + 3) / 7);
/** The Monday that opens a week. */
export const weekStart = (week: number): number => week * 7 - 3;

/** The year and month (0-11) of a day. */
export function monthOf(day: number): { year: number; month: number } {
  const d = new Date(day * DAY_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
}

/** The first day of a month, and how many days it has; months roll over into the next or previous year. */
export function monthSpan(year: number, month: number): { first: number; days: number } {
  const first = Date.UTC(year, month, 1) / DAY_MS;
  return { first, days: Date.UTC(year, month + 1, 1) / DAY_MS - first };
}

/** "December 2026" */
export function monthTitle(year: number, month: number): string {
  const d = new Date(Date.UTC(year, month, 1));
  return `${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
