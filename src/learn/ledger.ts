/**
 * The skill ledger: which skills the player has met, how well they use them, and when each is due
 * for review. Kept in localStorage under one versioned key, a few numbers per skill.
 *
 * Stages, and how a skill climbs them (one stage per round at most; assisted rounds never promote):
 *   1 introduced   used in the player's own keys, or named by an item they solved, in an unassisted round
 *   2 practised    3 clean solves with it, the first and the latest at least 10 minutes apart
 *   3 fluent       5 clean solves, and 4 of its last 5 uses clean
 *   4 transferred  3 clean uses where the item did not ask for it, in at least 2 different modes
 *   5 automatic    clean again after a 7-day gap and after a 21-day gap, still 4 of the last 5 clean
 * Two shortcuts skip rounds: an expert placement raises skills to practised at most (placeSkills), and a
 * passed speed kata makes a transferred skill automatic (kataPromote, see kata.ts).
 * Clean: solved, unassisted, in no more keys than the teaching par. An unsolved or assisted round is a
 * failure for the skills the item needed; two in a row drop a fluent or better skill one stage (never
 * below practised). A solve over par is neither.
 */
import { parseKeys } from '../vim/keys';
import type { RoundRecord } from './index';
import { skillsOf, skillsOfTag } from './parse';
import { isSkill } from './skills';

export const LEDGER_KEY = 'glyphwalker.ledger.v1';
const VERSION = 1;

/** Review intervals in minutes, by Leitner box: now, 30 minutes, then 1, 3, 7, 16, 35 and 80 days. */
export const INTERVALS = [0, 30, 1440, 3 * 1440, 7 * 1440, 16 * 1440, 35 * 1440, 80 * 1440] as const;
export const DAY = 1440;

export interface Entry {
  stage: number;
  /** Rounds whose item needed the skill or whose keys used it. */
  seen: number;
  /** Rounds where the player's own keys used it. */
  used: number;
  /** Clean solves that used it. */
  clean: number;
  /** Minute of the last use (minutes since 1970; 0 never). */
  last: number;
  /** Leitner box, 0 to 7. */
  box: number;
  /** Minute the next review is due. */
  due: number;
  /** The last five uses and failures, newest in bit 0 (1 clean). */
  hist: number;
  /** How many bits of `hist` are filled, up to 5. */
  histN: number;
  /** Failures in a row. */
  fails: number;
  /** One bit per mode where it was used cleanly. */
  sources: number;
  /** 1: clean after a gap of 7 days or more; 2: after 21 days or more. */
  recall: number;
  /** Minute of the first clean use. */
  first: number;
  /** Clean uses where the item did not name the skill. */
  free: number;
}

export interface Ledger {
  skills: Record<string, Entry>;
}

/** A stage change made by one round. */
export interface Change {
  id: string;
  from: number;
  to: number;
}

const FIELDS: readonly (keyof Entry)[] = ['stage', 'seen', 'used', 'clean', 'last', 'box', 'due', 'hist', 'histN', 'fails', 'sources', 'recall', 'first', 'free'];
const SOURCES: readonly RoundRecord['source'][] = ['battle', 'arena', 'golf', 'daily', 'gauntlet', 'practice'];

export const minuteOf = (ms: number) => Math.floor(ms / 60000);
export const popcount = (n: number) => {
  let c = 0;
  for (let x = n; x; x &= x - 1) c++;
  return c;
};

export function blankEntry(): Entry {
  return { stage: 0, seen: 0, used: 0, clean: 0, last: 0, box: 0, due: 0, hist: 0, histN: 0, fails: 0, sources: 0, recall: 0, first: 0, free: 0 };
}

/* ---------- storage ---------- */

export function encodeLedger(led: Ledger): string {
  const s: Record<string, number[]> = {};
  for (const [id, e] of Object.entries(led.skills)) s[id] = FIELDS.map((f) => e[f]);
  return JSON.stringify({ v: VERSION, s });
}

/** Anything unreadable, from another version or for unknown skills is dropped (old saves may go). */
export function decodeLedger(raw: string | null): Ledger {
  const led: Ledger = { skills: {} };
  if (!raw) return led;
  try {
    const o = JSON.parse(raw) as { v?: unknown; s?: unknown };
    if (o?.v !== VERSION || !o.s || typeof o.s !== 'object') return led;
    for (const [id, row] of Object.entries(o.s as Record<string, unknown>)) {
      if (!isSkill(id) || !Array.isArray(row) || row.length !== FIELDS.length || !row.every((n) => Number.isFinite(n))) continue;
      const e = blankEntry();
      FIELDS.forEach((f, i) => (e[f] = Number(row[i])));
      led.skills[id] = e;
    }
  } catch {
    /* a corrupt ledger starts over */
  }
  return led;
}

export function loadLedger(): Ledger {
  try {
    return decodeLedger(typeof localStorage !== 'undefined' ? localStorage.getItem(LEDGER_KEY) : null);
  } catch {
    return { skills: {} };
  }
}

export function saveLedger(led: Ledger) {
  try {
    localStorage.setItem(LEDGER_KEY, encodeLedger(led));
  } catch {
    /* playing without persistence is fine */
  }
}

/* ---------- rounds ---------- */

/**
 * The skills an item asks for (its tags, or else its solution's skills), less the walking when it does
 * more than walk: losing a repair round should not count against the motions that reached it.
 */
export function neededSkills(r: Pick<RoundRecord, 'solution' | 'skills'>): Set<string> {
  const named = (r.skills ?? []).flatMap(skillsOfTag).filter(isSkill);
  const all = named.length ? named : skillsOf(r.solution);
  const core = all.filter((id) => !id.startsWith('mo.') && id !== 'ct.motion');
  return new Set(core.length ? core : all);
}

/** Is this round a clean solve (solved, unassisted, at or under the teaching par)? */
export function isClean(r: Pick<RoundRecord, 'keys' | 'solution' | 'solved' | 'assisted'>): boolean {
  return r.solved && !r.assisted && r.keys.length <= parseKeys(r.solution).length;
}

/** Fold one round into the ledger. Returns the stage changes it caused. */
export function applyRound(led: Ledger, r: RoundRecord, nowMs: number): Change[] {
  const now = minuteOf(nowMs);
  const used = new Set(skillsOf(r.keys).filter(isSkill));
  const named = new Set((r.skills ?? []).flatMap(skillsOfTag).filter(isSkill));
  const needed = neededSkills(r);
  const clean = isClean(r);
  const failed = !r.solved || r.assisted;
  const source = 1 << Math.max(0, SOURCES.indexOf(r.source));
  const changes: Change[] = [];
  for (const id of new Set([...needed, ...used])) {
    const e = (led.skills[id] ??= blankEntry());
    const before = e.stage;
    e.seen++;
    if (used.has(id)) e.used++;
    if (failed) {
      if (needed.has(id) && e.stage > 0) fail(e, now);
    } else {
      if (e.stage === 0 && (used.has(id) || named.has(id))) {
        e.stage = 1;
        e.box = 0;
        e.due = now;
      }
      if (used.has(id) && e.stage > 0) {
        if (clean) {
          succeed(e, now, source, !named.has(id));
          promote(e, now);
        } else push(e, false);
      }
    }
    if (used.has(id)) e.last = now;
    if (e.stage !== before) changes.push({ id, from: before, to: e.stage });
  }
  return changes;
}

function push(e: Entry, clean: boolean) {
  e.hist = ((e.hist << 1) | (clean ? 1 : 0)) & 31;
  e.histN = Math.min(5, e.histN + 1);
}

function succeed(e: Entry, now: number, source: number, unprompted: boolean) {
  // a recall counts from the last time the skill was used at all
  const gap = e.last ? now - e.last : 0;
  if (gap >= 21 * DAY) e.recall |= 3;
  else if (gap >= 7 * DAY) e.recall |= 1;
  e.clean++;
  push(e, true);
  e.fails = 0;
  e.sources |= source;
  if (unprompted) e.free++;
  if (!e.first) e.first = now;
  // only a review that was due moves the skill to a longer interval
  if (e.due <= now) {
    e.box = Math.min(e.box + 1, INTERVALS.length - 1);
    e.due = now + INTERVALS[e.box];
  }
}

function fail(e: Entry, now: number) {
  push(e, false);
  e.fails++;
  e.box = Math.max(0, e.box - 2);
  e.due = now;
  if (e.fails >= 2 && e.stage >= 3) {
    e.stage--;
    e.fails = 0;
  }
}

/* ---------- shortcuts past the round-by-round rules ---------- */

/** The highest stage a placement may give: it proves a skill is known, not that it is fluent. */
export const PLACEMENT_CAP = 2;

/**
 * Expert placement: raise each skill to `stage` (capped at PLACEMENT_CAP). Never lowers a stage and leaves
 * skills already there untouched. A raised skill counts as three clean uses and comes up for review in one to
 * three days (staggered so a big placement does not fall due all at once).
 */
export function placeSkills(led: Ledger, ids: readonly string[], stage: number, nowMs: number): Change[] {
  const to = Math.min(PLACEMENT_CAP, Math.max(0, Math.floor(stage)));
  const now = minuteOf(nowMs);
  const changes: Change[] = [];
  [...new Set(ids)].filter(isSkill).forEach((id, i) => {
    const e = (led.skills[id] ??= blankEntry());
    if (e.stage >= to) return;
    changes.push({ id, from: e.stage, to });
    e.stage = to;
    e.clean = Math.max(e.clean, 3);
    if (!e.histN) {
      e.hist = 0b111;
      e.histN = 3;
    }
    if (!e.first) e.first = now;
    e.box = Math.max(e.box, 2);
    e.due = Math.max(e.due, now + INTERVALS[2] * (1 + (i % 3)));
  });
  return changes;
}

/** A passed speed kata makes a transferred skill automatic. Other stages are left alone. */
export function kataPromote(led: Ledger, id: string): Change | null {
  const e = led.skills[id];
  if (!e || e.stage !== 4) return null;
  e.stage = 5;
  e.fails = 0;
  return { id, from: 4, to: 5 };
}

function promote(e: Entry, now: number) {
  const recent = popcount(e.hist & 31);
  if (e.stage === 1 && e.clean >= 3 && now - e.first >= 10) e.stage = 2;
  else if (e.stage === 2 && e.clean >= 5 && e.histN >= 5 && recent >= 4) e.stage = 3;
  else if (e.stage === 3 && e.free >= 3 && popcount(e.sources) >= 2) e.stage = 4;
  else if (e.stage === 4 && (e.recall & 3) === 3 && recent >= 4) e.stage = 5;
}
