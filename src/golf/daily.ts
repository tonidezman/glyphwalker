import { HOLES, type Hole } from './holes';

/** A local calendar day, `YYYY-MM-DD`. */
export type Day = string;

export interface DailyState {
  /** The last day the daily hole was finished. */
  last: Day | null;
  streak: number;
  longest: number;
}

const KEY = 'glyphwalker.golf.daily.v1';
const EMPTY: DailyState = { last: null, streak: 0, longest: 0 };

export function dayOf(d: Date): Day {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dayNumber(day: Day): number {
  const [y, m, d] = day.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

function shift(day: Day, by: number): Day {
  const t = new Date(Date.UTC(1970, 0, 1 + dayNumber(day) + by));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/**
 * The same hole for everyone on a given day. Stepping by a number coprime with the hole count
 * visits every hole once before any repeats, and neighbouring days land far apart.
 */
export function dailyHole(day: Day): Hole {
  const n = HOLES.length;
  let step = 23;
  while (gcd(step, n) !== 1) step++;
  const i = (((dayNumber(day) * step + 11) % n) + n) % n;
  return HOLES[i];
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/** The streak after finishing the daily hole on `day`. */
export function advance(s: DailyState, day: Day): DailyState {
  if (s.last === day) return s;
  const streak = s.last !== null && shift(s.last, 1) === day ? s.streak + 1 : 1;
  return { last: day, streak, longest: Math.max(s.longest, streak) };
}

/** The streak as it stands on `day`: alive if the daily was finished today or yesterday. */
export function liveStreak(s: DailyState, day: Day): number {
  return s.last === day || (s.last !== null && shift(s.last, 1) === day) ? s.streak : 0;
}

export function loadDaily(): DailyState {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    const s = raw ? (JSON.parse(raw) as Partial<DailyState>) : {};
    return { last: typeof s.last === 'string' ? s.last : null, streak: Number(s.streak) || 0, longest: Number(s.longest) || 0 };
  } catch {
    return { ...EMPTY };
  }
}

/** Record a finished daily hole; returns the new state. */
export function recordDaily(day: Day): DailyState {
  const s = advance(loadDaily(), day);
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* playing without persistence is fine */
  }
  return s;
}
