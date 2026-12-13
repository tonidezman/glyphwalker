/**
 * Speed katas: five quick reps of one transferred skill against the clock. Five clean reps (solved without
 * help, within par) whose total time beats the target make the skill automatic at once, instead of after the
 * weeks of recall gaps the ledger otherwise waits for. An automatic skill can still run katas for a best time.
 * Each rep is also an ordinary practice round in the ledger.
 */
import { kataPromote, loadLedger, saveLedger, type Change } from './ledger';

export const KATA_REPS = 5;
/** The stage a skill needs before it can run a kata (transferred). */
export const KATA_STAGE = 4;
/** A rep's clock runs from the moment it appears: this long to take it in, then this long per key of par. */
const READ_MS = 2500;
const PER_KEY_MS = 450;

/** Time to beat for one rep of `par` keys. */
export const repTarget = (par: number): number => READ_MS + PER_KEY_MS * Math.max(1, par);

export interface Rep {
  par: number;
  keys: number;
  ms: number;
  solved: boolean;
  assisted: boolean;
}

export const repClean = (r: Rep): boolean => r.solved && !r.assisted && r.keys <= r.par;

export interface KataVerdict {
  reps: number;
  clean: number;
  /** Total time over the reps, and the total of their targets. */
  ms: number;
  target: number;
  passed: boolean;
}

export function judgeKata(reps: readonly Rep[]): KataVerdict {
  const ms = reps.reduce((n, r) => n + r.ms, 0);
  const target = reps.reduce((n, r) => n + repTarget(r.par), 0);
  const clean = reps.filter(repClean).length;
  return { reps: reps.length, clean, ms, target, passed: reps.length >= KATA_REPS && clean === reps.length && ms <= target };
}

/* ---------- storage: the best passing time per skill, and when it was first passed ---------- */

export const KATA_KEY = 'glyphwalker.speedkata.v1';

export interface KataBook {
  /** Best total time of a passed kata, ms. */
  best: Record<string, number>;
  /** When the skill first passed a kata (ms since 1970). */
  passed: Record<string, number>;
}

function numbers(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (v && typeof v === 'object' && !Array.isArray(v))
    for (const [k, n] of Object.entries(v)) if (typeof n === 'number' && Number.isFinite(n) && n > 0) out[k] = n;
  return out;
}

export function decodeKatas(raw: string | null): KataBook {
  try {
    const o = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    if (o?.v === 1) return { best: numbers(o.best), passed: numbers(o.passed) };
  } catch {
    /* a damaged book starts over */
  }
  return { best: {}, passed: {} };
}

export function loadKatas(): KataBook {
  try {
    return decodeKatas(typeof localStorage !== 'undefined' ? localStorage.getItem(KATA_KEY) : null);
  } catch {
    return { best: {}, passed: {} };
  }
}

function saveKatas(b: KataBook) {
  try {
    localStorage.setItem(KATA_KEY, JSON.stringify({ v: 1, ...b }));
  } catch {
    /* playing without persistence is fine */
  }
}

export interface KataOutcome {
  verdict: KataVerdict;
  /** The stage change a passed kata caused (transferred to automatic), if any. */
  promoted: Change | null;
  /** Best passing time for the skill, after this kata. */
  best: number | null;
  improved: boolean;
}

/** Settle a finished kata: keep a best time and promote a transferred skill when it passed. */
export function settleKata(id: string, reps: readonly Rep[], nowMs: number): KataOutcome {
  const verdict = judgeKata(reps);
  const book = loadKatas();
  if (!verdict.passed) return { verdict, promoted: null, best: book.best[id] ?? null, improved: false };
  const prev = book.best[id];
  const improved = prev === undefined || verdict.ms < prev;
  if (improved) book.best[id] = verdict.ms;
  book.passed[id] ??= nowMs;
  saveKatas(book);
  const led = loadLedger();
  const promoted = kataPromote(led, id);
  if (promoted) saveLedger(led);
  return { verdict, promoted, best: book.best[id], improved };
}

/** "4.3 s" (kept on one line), "1:02". */
export function secondsText(ms: number): string {
  const s = Math.max(0, ms) / 1000;
  if (s < 60) return `${s.toFixed(1)}\u00a0s`;
  const whole = Math.round(s);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
