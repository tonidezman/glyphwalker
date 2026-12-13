/**
 * What the Gauntlet keeps: the run in progress (saved at every step, so a reload resumes it), the last twenty
 * finished runs, and the best score of each Gauntlet of the week. Old saves are simply discarded when their
 * shape does not match.
 */
import { DIFFICULTIES, type Difficulty } from '../../rules';
import { isRecord, readJson, removeKey, writeJson } from '../shared/store';
import type { Outcome, RunState } from './run';

export interface RunRecord {
  seed: number;
  /** The frozen pool the run was dealt from (records from before pools were versioned read as 1). */
  pool: number;
  difficulty: Difficulty;
  /** UTC day number the run ended on. */
  day: number;
  outcome: Exclude<Outcome, 'running'>;
  /** The quire reached (0-2). */
  act: number;
  score: number;
  /** Blots held at the end (for the achievements). */
  blots?: number;
  /** Set when the run was a Gauntlet of the week. */
  week?: number;
}

const RUN_KEY = 'glyphwalker.gauntlet.run.v2';
const HISTORY_KEY = 'glyphwalker.gauntlet.history.v1';
const WEEKLY_KEY = 'glyphwalker.gauntlet.weekly.v1';
export const HISTORY_SIZE = 20;
/** Weeks whose bests are kept. */
export const WEEKS_KEPT = 12;

const isDifficulty = (x: unknown): x is Difficulty => (DIFFICULTIES as readonly unknown[]).includes(x);

export function loadRun(): RunState | null {
  const s = readJson(RUN_KEY);
  if (!isRecord(s) || s.v !== 2 || s.outcome !== 'running' || !Array.isArray(s.path) || !Array.isArray(s.boons) || !Array.isArray(s.done) || !isRecord(s.tally)) return null;
  if (typeof s.seed !== 'number' || typeof s.pool !== 'number' || !isDifficulty(s.difficulty)) return null;
  return s as unknown as RunState;
}

export function saveRun(s: RunState): void {
  if (s.outcome === 'running') writeJson(RUN_KEY, s);
  else removeKey(RUN_KEY);
}

export function loadHistory(): RunRecord[] {
  const raw = readJson(HISTORY_KEY);
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x): RunRecord[] => {
    if (!isRecord(x) || typeof x.seed !== 'number' || typeof x.score !== 'number' || typeof x.act !== 'number' || !isDifficulty(x.difficulty)) return [];
    const pool = typeof x.pool === 'number' ? x.pool : 1;
    return [{ ...(x as unknown as RunRecord), pool }];
  });
}

/** Newest first, at most twenty. */
export const pushRecord = (list: readonly RunRecord[], r: RunRecord): RunRecord[] => [r, ...list].slice(0, HISTORY_SIZE);

export function recordRun(r: RunRecord): RunRecord[] {
  const list = pushRecord(loadHistory(), r);
  writeJson(HISTORY_KEY, list);
  return list;
}

/** Best score on a difficulty among the kept runs (0 if none). */
export const bestScore = (list: readonly RunRecord[], d: Difficulty): number => Math.max(0, ...list.filter((x) => x.difficulty === d).map((x) => x.score));

/* ---------- the Gauntlet of the week ---------- */

/** Bests per week and difficulty: {"<week>": {"medium": 4120}}. */
export type WeeklyBook = Record<number, Partial<Record<Difficulty, number>>>;

export function loadWeekly(): WeeklyBook {
  const raw = readJson(WEEKLY_KEY);
  const out: WeeklyBook = {};
  if (!isRecord(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (!/^\d+$/.test(k) || !isRecord(v)) continue;
    const bests: Partial<Record<Difficulty, number>> = {};
    for (const d of DIFFICULTIES) if (typeof v[d] === 'number') bests[d] = v[d];
    out[Number(k)] = bests;
  }
  return out;
}

export const weeklyBest = (book: WeeklyBook, week: number, d: Difficulty): number | null => book[week]?.[d] ?? null;

/** A finished weekly run's score goes in its week's book; weeks older than twelve are dropped. */
export function withWeekly(book: WeeklyBook, week: number, d: Difficulty, score: number): { book: WeeklyBook; isBest: boolean } {
  const prev = weeklyBest(book, week, d);
  const isBest = prev === null || score > prev;
  const out: WeeklyBook = {};
  for (const [k, v] of Object.entries(book)) if (Number(k) > week - WEEKS_KEPT) out[Number(k)] = v;
  out[week] = { ...book[week], [d]: isBest ? score : prev };
  return { book: out, isBest };
}

export function recordWeekly(week: number, d: Difficulty, score: number): { book: WeeklyBook; isBest: boolean } {
  const res = withWeekly(loadWeekly(), week, d, score);
  writeJson(WEEKLY_KEY, res.book);
  return res;
}
