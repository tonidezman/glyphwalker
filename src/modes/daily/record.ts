/**
 * Daily Kata results: the first attempt at each of a day's three katas, kept for 400 days in one compact
 * localStorage entry, plus the streak, the strip of recent days, the week's summary and the month's calendar.
 *
 * Stored as {v:1, best, days:{"<utc day>": "17.15.72x|9.8.31x|23.20.120x!"}}: per kata keys.par.tenths of a second,
 * the difficulty it was played on (e m h x: Easy to Hardcore; absent in saves from before it was kept), "!" when
 * it was given up, "" when it has not been played yet. A kata whose clock has started is marked apart, so closing
 * the page mid-kata counts it as given up instead of granting a second first attempt.
 */
import { DIFFICULTIES, DIFFICULTY_INFO, type Difficulty } from '../../rules';
import { monthSpan, monthTitle, shortDate, weekdayShort, weekOf, weekStart } from '../shared/day';
import { fmtTime } from '../shared/puzzle';
import { isRecord, readJson, removeKey, writeJson } from '../shared/store';
import { FIRST_DAY, SLOTS } from './kata';

export interface KataResult {
  keys: number;
  par: number;
  ms: number;
  solved: boolean;
  /** The difficulty it was played on, when known. */
  mode?: Difficulty;
}

/** A difficulty's letter in the save. */
const MODE_LETTER: Record<Difficulty, string> = { easy: 'e', medium: 'm', hard: 'h', hardcore: 'x' };

export type DayRecord = readonly (KataResult | null)[];

export interface DailyBook {
  days: Readonly<Record<number, DayRecord>>;
  /** Longest streak ever, kept apart so pruning old days never shortens it. */
  best: number;
}

const KEY = 'glyphwalker.kata.v1';
const LIVE_KEY = 'glyphwalker.kata.live.v1';
export const KEEP_DAYS = 400;
const N = SLOTS.length;

export const emptyDay = (): DayRecord => Array.from({ length: N }, () => null);

export function encodeResult(r: KataResult | null): string {
  return r ? `${r.keys}.${r.par}.${Math.round(r.ms / 100)}${r.mode ? MODE_LETTER[r.mode] : ''}${r.solved ? '' : '!'}` : '';
}

export function decodeResult(s: string): KataResult | null {
  const m = /^(\d+)\.(\d+)\.(\d+)([emhx]?)(!?)$/.exec(s);
  if (!m) return null;
  const mode = DIFFICULTIES.find((d) => MODE_LETTER[d] === m[4]);
  return { keys: Number(m[1]), par: Number(m[2]), ms: Number(m[3]) * 100, solved: m[5] === '', ...(mode ? { mode } : {}) };
}

export const encodeDay = (rec: DayRecord): string => rec.map(encodeResult).join('|');

export function decodeDay(s: string): DayRecord {
  const parts = s.split('|');
  return Array.from({ length: N }, (_, i) => decodeResult(parts[i] ?? ''));
}

export function loadBook(): DailyBook {
  const raw = readJson(KEY);
  if (!isRecord(raw) || raw.v !== 1 || !isRecord(raw.days)) return { days: {}, best: 0 };
  const days: Record<number, DayRecord> = {};
  for (const [k, v] of Object.entries(raw.days)) if (/^\d+$/.test(k) && typeof v === 'string') days[Number(k)] = decodeDay(v);
  return { days, best: Math.max(0, Math.floor(Number(raw.best) || 0)) };
}

export function saveBook(b: DailyBook): void {
  const days: Record<string, string> = {};
  for (const [k, rec] of Object.entries(b.days)) days[k] = encodeDay(rec);
  writeJson(KEY, { v: 1, best: b.best, days });
}

/** Only the first attempt counts: a kata that already has a result keeps it. Drops days older than 400. */
export function withResult(b: DailyBook, day: number, slot: number, r: KataResult): DailyBook {
  const rec = b.days[day] ?? emptyDay();
  if (rec[slot]) return b;
  const next = rec.map((x, i) => (i === slot ? r : x));
  const days: Record<number, DayRecord> = {};
  for (const [k, v] of Object.entries(b.days)) if (Number(k) > day - KEEP_DAYS) days[Number(k)] = v;
  days[day] = next;
  const book = { days, best: b.best };
  return { days, best: Math.max(b.best, longestRun(book)) };
}

/* ---------- a kata in progress ---------- */

export interface Begun {
  day: number;
  slot: number;
  par: number;
}

/** A kata's clock started (cleared again when its result is kept). */
export const markBegun = (b: Begun): void => writeJson(LIVE_KEY, b);
export const clearBegun = (): void => removeKey(LIVE_KEY);

export function loadBegun(): Begun | null {
  const raw = readJson(LIVE_KEY);
  return isRecord(raw) && typeof raw.day === 'number' && typeof raw.slot === 'number' && typeof raw.par === 'number' ? { day: raw.day, slot: raw.slot, par: raw.par } : null;
}

/** A kata left mid-way (the page closed) counts as given up; `settled` names it when that happened. */
export function settleBegun(b: DailyBook, begun: Begun | null): { book: DailyBook; settled: Begun | null } {
  if (!begun || begun.slot < 0 || begun.slot >= N || b.days[begun.day]?.[begun.slot]) return { book: b, settled: null };
  return { book: withResult(b, begun.day, begun.slot, { keys: 0, par: begun.par, ms: 0, solved: false }), settled: begun };
}

/* ---------- streaks ---------- */

/** Index of the first kata not yet played that day, or -1 once all three are. */
export const nextSlot = (rec: DayRecord | undefined): number => (rec ? rec.findIndex((r) => r === null) : 0);

/** A day counts toward the streak once all three katas are played and at least one was solved. */
export const counts = (rec: DayRecord | undefined): boolean => !!rec && rec.every((r) => r !== null) && rec.some((r) => r?.solved);

/** The streak alive on `today`: counted days in a row ending today, or yesterday while today is still open. */
export function streakOn(b: DailyBook, today: number): number {
  let d = counts(b.days[today]) ? today : today - 1;
  let n = 0;
  while (counts(b.days[d])) {
    n++;
    d--;
  }
  return n;
}

/** The longest run of counted days in the book. */
export function longestRun(b: DailyBook): number {
  const days = Object.keys(b.days)
    .map(Number)
    .filter((d) => counts(b.days[d]))
    .sort((x, y) => x - y);
  let best = 0;
  let run = 0;
  days.forEach((d, i) => {
    run = i > 0 && days[i - 1] === d - 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

export interface Totals {
  played: number;
  solved: number;
  /** Keys and par over the solved katas only. */
  keys: number;
  par: number;
  /** Time over every kata played. */
  ms: number;
}

export function totals(rec: DayRecord): Totals {
  const t: Totals = { played: 0, solved: 0, keys: 0, par: 0, ms: 0 };
  for (const r of rec) {
    if (!r) continue;
    t.played++;
    t.ms += r.ms;
    if (!r.solved) continue;
    t.solved++;
    t.keys += r.keys;
    t.par += r.par;
  }
  return t;
}

/* ---------- the strip, the week and the month ---------- */

/** `void`: before the first kata was set; `future`: not yet come. */
export type CellState = 'todo' | 'missed' | 'partial' | 'failed' | 'done' | 'perfect' | 'future' | 'void';

export interface StripCell {
  day: number;
  state: CellState;
  today: boolean;
}

export function cellState(rec: DayRecord | undefined, isToday: boolean): CellState {
  const played = rec?.filter((r) => r !== null) ?? [];
  if (!played.length) return isToday ? 'todo' : 'missed';
  if (played.length < N) return 'partial';
  if (!played.some((r) => r.solved)) return 'failed';
  return played.every((r) => r.solved && r.keys <= r.par) ? 'perfect' : 'done';
}

/** A cell on the calendar: also knows the days before the Daily began and the days still to come. */
export function calendarState(b: DailyBook, day: number, today: number): CellState {
  if (day > today) return 'future';
  if (day < FIRST_DAY && !b.days[day]) return 'void';
  return cellState(b.days[day], day === today);
}

/** The last `n` days, oldest first, ending today. */
export function strip(b: DailyBook, today: number, n = 14): StripCell[] {
  return Array.from({ length: n }, (_, i) => {
    const day = today - n + 1 + i;
    return { day, state: cellState(b.days[day], day === today), today: day === today };
  });
}

/** One mark per kata: ■ at or under par, □ solved over par, × given up, · not played yet. */
export const marks = (rec: DayRecord): string => rec.map((r) => (!r ? '·' : !r.solved ? '×' : r.keys <= r.par ? '■' : '□')).join('');

export interface WeekDay {
  day: number;
  state: CellState;
  marks: string;
}

export interface WeekSummary {
  /** The Monday that opens the week. */
  start: number;
  /** Monday to Sunday. */
  days: WeekDay[];
  /** Days with at least one kata played, katas played and solved. */
  daysPlayed: number;
  played: number;
  solved: number;
  /** Keys and par over the solved katas. */
  keys: number;
  par: number;
  /** The week's best day: most katas solved, then fewest keys over par, then the quickest. */
  best: { day: number; solved: number; over: number } | null;
}

/** The week (Monday to Sunday, UTC) that holds `today`, against par. */
export function weekSummary(b: DailyBook, today: number): WeekSummary {
  const start = weekStart(weekOf(today));
  const w: WeekSummary = { start, days: [], daysPlayed: 0, played: 0, solved: 0, keys: 0, par: 0, best: null };
  let bestMs = Infinity;
  for (let day = start; day < start + 7; day++) {
    const rec = b.days[day];
    w.days.push({ day, state: calendarState(b, day, today), marks: marks(rec ?? emptyDay()) });
    if (!rec) continue;
    const t = totals(rec);
    if (!t.played) continue;
    w.daysPlayed++;
    w.played += t.played;
    w.solved += t.solved;
    w.keys += t.keys;
    w.par += t.par;
    const over = t.keys - t.par;
    const b0 = w.best;
    if (t.solved && (!b0 || t.solved > b0.solved || (t.solved === b0.solved && (over < b0.over || (over === b0.over && t.ms < bestMs))))) {
      w.best = { day, solved: t.solved, over };
      bestMs = t.ms;
    }
  }
  return w;
}

export interface MonthCell {
  day: number;
  /** Day of the month, 1-31. */
  date: number;
  state: CellState;
  today: boolean;
  marks: string;
}

export interface MonthView {
  year: number;
  month: number;
  title: string;
  /** Monday-first weeks; null pads the days outside the month. */
  weeks: (MonthCell | null)[][];
  /** Days with every kata played, and the days all at par or under. */
  played: number;
  perfect: number;
  solved: number;
}

/** A month of the calendar, as Monday-first weeks. */
export function monthGrid(b: DailyBook, year: number, month: number, today: number): MonthView {
  const { first, days } = monthSpan(year, month);
  const lead = (first - weekStart(weekOf(first))) % 7;
  const cells: (MonthCell | null)[] = Array.from({ length: lead }, () => null);
  let played = 0;
  let perfect = 0;
  let solved = 0;
  for (let i = 0; i < days; i++) {
    const day = first + i;
    const state = calendarState(b, day, today);
    const rec = b.days[day];
    if (state === 'done' || state === 'perfect' || state === 'failed') played++;
    if (state === 'perfect') perfect++;
    if (rec) solved += totals(rec).solved;
    cells.push({ day, date: i + 1, state, today: day === today, marks: rec ? marks(rec) : '' });
  }
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const d = new Date(Date.UTC(year, month, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), title: monthTitle(year, month), weeks, played, perfect, solved };
}

/* ---------- share lines ---------- */

/**
 * A spoiler-free line to paste anywhere, stamped with the pool version so two lines are known to be the same
 * katas, e.g. "Glyphwalker Daily #42 ■□■ · 17/15 keys · 1:12 · streak 5 · v1". A day played on another difficulty
 * than Medium says so before the version ("· streak 5 · Hardcore · v1"), since the rules change the katas' stakes.
 */
export function shareLine(no: number, rec: DayRecord, streak: number, pool = 1): string {
  const t = totals(rec);
  const parts = [`Glyphwalker Daily #${no} ${marks(rec)}`];
  if (t.solved < N) parts.push(`${t.solved}/${N} solved`);
  if (t.solved) parts.push(`${t.keys}/${t.par} keys`);
  parts.push(fmtTime(t.ms), `streak ${streak}`);
  const mode = dayMode(rec);
  if (mode && mode !== 'medium') parts.push(DIFFICULTY_INFO[mode].name);
  parts.push(`v${pool}`);
  return parts.join(' · ');
}

/** The difficulty a day's katas were played on: the easiest of them, so a day that changed never claims more. */
export function dayMode(rec: DayRecord): Difficulty | null {
  const modes = rec.flatMap((r) => (r?.mode ? [DIFFICULTIES.indexOf(r.mode)] : []));
  return modes.length ? DIFFICULTIES[Math.min(...modes)] : null;
}

/** The week as one line: "Glyphwalker Daily week of 7 Dec ■■■ ■□■ ×■■ ··· ··· ··· ··· · 8/9 solved · 40/38 keys · best Tue · v1". */
export function weekLine(w: WeekSummary, pool = 1): string {
  const parts = [`Glyphwalker Daily week of ${shortDate(w.start)} ${w.days.map((d) => d.marks).join(' ')}`];
  parts.push(`${w.solved}/${w.played} solved`);
  if (w.solved) parts.push(`${w.keys}/${w.par} keys`);
  if (w.best) parts.push(`best ${weekdayShort(w.best.day)}`);
  parts.push(`v${pool}`);
  return parts.join(' · ');
}
