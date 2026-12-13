/**
 * Lifetime totals over every recorded round in every mode, for the Profile and the achievements. Unlike an
 * adventure's own stats they survive a new game. Kept in one small localStorage entry; anything unreadable
 * starts over (old saves may go).
 */
import { parseKeys } from '../vim';
import type { RoundRecord } from './index';
import { isClean } from './ledger';
import { parseCommands } from './parse';

export const TALLY_KEY = 'glyphwalker.tally.v1';
const VERSION = 1;

export type Source = RoundRecord['source'];
export const SOURCES: readonly Source[] = ['battle', 'arena', 'golf', 'daily', 'gauntlet', 'practice'];

/** A solve this short or longer can set the fastest time (a two-key reach proves little). */
export const QUICK_MIN_KEYS = 4;

export interface SourceTally {
  rounds: number;
  solved: number;
  /** Solved without help in no more keys than the teaching par. */
  clean: number;
  keys: number;
}

export interface Tally {
  by: Record<Source, SourceTally>;
  /** Solved without help in no more keys than the best known solution. */
  sharp: number;
  /** Clean rounds in a row right now, and the longest such run. */
  run: number;
  bestRun: number;
  /** The fastest clean solve of at least QUICK_MIN_KEYS keys, in ms (0: none yet). */
  fastest: number;
  /** Solved without help and without taking anything back (see undid). */
  steady: number;
}

const blankSource = (): SourceTally => ({ rounds: 0, solved: 0, clean: 0, keys: 0 });

export function blankTally(): Tally {
  const by = {} as Record<Source, SourceTally>;
  for (const s of SOURCES) by[s] = blankSource();
  return { by, sharp: 0, run: 0, bestRun: 0, fastest: 0, steady: 0 };
}

/** Did these keys take anything back: u, U, Ctrl-R, g- or g+, :undo or :redo? (Typed text and arguments do not count.) */
export function undid(keys: readonly string[]): boolean {
  return parseCommands(keys).some((c) => c.skills.includes('un.undo') || c.skills.includes('un.redo') || /^\d*(U|g-|g\+)$/.test(c.keys.join('')));
}

/** Every source added up. */
export function totalOf(t: Tally): SourceTally {
  const sum = blankSource();
  for (const s of SOURCES) for (const k of Object.keys(sum) as (keyof SourceTally)[]) sum[k] += t.by[s][k];
  return sum;
}

/** Fold one round in (pure: returns a new tally). */
export function addRound(t: Tally, r: RoundRecord): Tally {
  const clean = isClean(r);
  const keys = r.keys.length;
  const sharp = clean && keys <= parseKeys(r.best ?? r.solution).length;
  const src = SOURCES.includes(r.source) ? r.source : 'practice';
  const cur = t.by[src];
  const by = { ...t.by, [src]: { rounds: cur.rounds + 1, solved: cur.solved + (r.solved ? 1 : 0), clean: cur.clean + (clean ? 1 : 0), keys: cur.keys + keys } };
  const run = clean ? t.run + 1 : 0;
  const quick = clean && keys >= QUICK_MIN_KEYS && r.ms !== undefined && r.ms > 0 ? r.ms : 0;
  return {
    by,
    sharp: t.sharp + (sharp ? 1 : 0),
    run,
    bestRun: Math.max(t.bestRun, run),
    fastest: quick && (!t.fastest || quick < t.fastest) ? Math.round(quick) : t.fastest,
    steady: t.steady + (r.solved && !r.assisted && !undid(r.keys) ? 1 : 0),
  };
}

/* ---------- storage ---------- */

const FIELDS: readonly (keyof SourceTally)[] = ['rounds', 'solved', 'clean', 'keys'];
const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

export function encodeTally(t: Tally): string {
  const by: Record<string, number[]> = {};
  for (const s of SOURCES) by[s] = FIELDS.map((f) => t.by[s][f]);
  return JSON.stringify({ v: VERSION, by, sharp: t.sharp, run: t.run, best: t.bestRun, fast: t.fastest, steady: t.steady });
}

export function decodeTally(raw: string | null): Tally {
  const t = blankTally();
  if (!raw) return t;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (o?.v !== VERSION || typeof o.by !== 'object' || o.by === null) return t;
    const by = o.by as Record<string, unknown>;
    for (const s of SOURCES) {
      const row = by[s];
      if (Array.isArray(row)) FIELDS.forEach((f, i) => (t.by[s][f] = count(row[i])));
    }
    t.sharp = count(o.sharp);
    t.run = count(o.run);
    t.bestRun = Math.max(count(o.best), t.run);
    t.fastest = count(o.fast);
    t.steady = count(o.steady);
  } catch {
    /* a damaged tally starts over */
  }
  return t;
}

export function loadTally(): Tally {
  try {
    return decodeTally(typeof localStorage !== 'undefined' ? localStorage.getItem(TALLY_KEY) : null);
  } catch {
    return blankTally();
  }
}

export function recordTally(r: RoundRecord): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(TALLY_KEY, encodeTally(addRound(loadTally(), r)));
  } catch {
    /* playing without persistence is fine */
  }
}
