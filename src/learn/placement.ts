/**
 * Expert placement: about ten minutes of challenges that climb the belts, for players who already know Vim.
 *
 * The trial tests the belts in order, each with up to three challenges from different skill families of that
 * belt: two passes pass the belt, two misses fail it. It stops after two failed belts in a row, after the
 * Black belt, or when the clock runs out. A passed belt places every skill in it; any other belt still places
 * the families whose challenge was passed. Placement gives practised (stage 2) at most and never lowers a
 * stage (placeSkills in ledger.ts). Pure functions over the attempts so far; the Practice scene plays them.
 */
import { loadLedger, PLACEMENT_CAP, placeSkills, saveLedger, type Change } from './ledger';
import { BELTS, SKILLS } from './skills';

/** The trial's clock: when it runs out, the challenge on screen is the last. */
export const PLACEMENT_SECONDS = 600;
const TRIES_PER_BELT = 3;
const TO_DECIDE = 2;
const FAILED_BELTS_TO_STOP = 2;

/** One challenge of the trial: the belt and family it tests, through one skill. */
export interface Probe {
  belt: number;
  family: string;
  skill: string;
}

export interface Attempt extends Probe {
  passed: boolean;
}

export type BeltVerdict = 'passed' | 'failed' | 'partial' | 'untested';

export interface BeltResult {
  belt: number;
  verdict: BeltVerdict;
  /** Families with a passed challenge, and with a missed one. */
  passed: string[];
  failed: string[];
}

export const familyOf = (id: string): string => id.slice(0, id.indexOf('.'));

/** The skill families, as the trial names them. */
export const FAMILY_NAMES: Readonly<Record<string, string>> = {
  mo: 'motions',
  op: 'operators',
  to: 'text objects',
  ct: 'counts',
  dot: 'the dot',
  put: 'puts',
  reg: 'registers',
  mac: 'macros',
  vis: 'Visual mode',
  mk: 'marks',
  se: 'search',
  ex: 'the command line',
  num: 'numbers',
  cs: 'case',
  jn: 'joins',
  un: 'undo',
  in: 'Insert mode',
};

/** A challenge passes when solved without help, within par, inside this many ms of appearing. */
export const tryLimit = (par: number): number => 15000 + 1500 * Math.max(1, par);

export function tryPassed(r: { solved: boolean; assisted: boolean; keys: number; par: number; ms: number }): boolean {
  return r.solved && !r.assisted && r.keys <= r.par && r.ms <= tryLimit(r.par);
}

/** The families of a belt with something to deal, biggest first. */
export function beltFamilies(belt: number, can: (id: string) => boolean): string[] {
  const size = new Map<string, number>();
  for (const s of SKILLS) if (s.belt === belt && can(s.id)) size.set(familyOf(s.id), (size.get(familyOf(s.id)) ?? 0) + 1);
  return [...size].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([f]) => f);
}

const unique = (xs: string[]) => [...new Set(xs)];

export function beltResults(attempts: readonly Attempt[]): BeltResult[] {
  return BELTS.map(({ n }) => {
    const mine = attempts.filter((a) => a.belt === n);
    const p = mine.filter((a) => a.passed).length;
    const f = mine.length - p;
    const verdict: BeltVerdict = !mine.length ? 'untested' : p >= TO_DECIDE ? 'passed' : f >= TO_DECIDE ? 'failed' : 'partial';
    return {
      belt: n,
      verdict,
      passed: unique(mine.filter((a) => a.passed).map((a) => a.family)),
      failed: unique(mine.filter((a) => !a.passed).map((a) => a.family)),
    };
  });
}

/** The belt under test: the lowest one not yet decided. Null once the trial is over. */
export function currentBelt(attempts: readonly Attempt[], can: (id: string) => boolean): number | null {
  let fails = 0;
  for (const r of beltResults(attempts)) {
    if (r.verdict === 'passed') fails = 0;
    else if (r.verdict === 'failed') {
      if (++fails >= FAILED_BELTS_TO_STOP) return null;
    } else if (beltFamilies(r.belt, can).length) return r.belt;
  }
  return null;
}

/**
 * The next challenge: a skill of the belt under test, from one of its three biggest families not tried yet
 * (every family again once a small belt runs out), chosen by the seed. Null once the trial is over.
 */
export function nextProbe(attempts: readonly Attempt[], can: (id: string) => boolean, seed: number): Probe | null {
  const belt = currentBelt(attempts, can);
  if (belt === null) return null;
  const tried = attempts.filter((a) => a.belt === belt);
  if (tried.length >= TRIES_PER_BELT) return null;
  const families = beltFamilies(belt, can);
  const fresh = families.filter((f) => !tried.some((t) => t.family === f));
  const pool = (fresh.length ? fresh : families).slice(0, 3);
  const family = pool[Math.abs(seed) % pool.length];
  const skills = SKILLS.filter((s) => s.belt === belt && familyOf(s.id) === family && can(s.id)).map((s) => s.id);
  const untried = skills.filter((id) => !tried.some((t) => t.skill === id));
  const from = untried.length ? untried : skills;
  return { belt, family, skill: from[Math.abs(seed >> 3) % from.length] };
}

/** Skills the trial places: every skill of a passed belt, and the passed families of the other belts. */
export function placedSkills(attempts: readonly Attempt[]): string[] {
  return beltResults(attempts).flatMap((r) =>
    SKILLS.filter((s) => s.belt === r.belt && (r.verdict === 'passed' || r.passed.includes(familyOf(s.id)))).map((s) => s.id),
  );
}

/* ---------- the record of the last placement ---------- */

export const PLACEMENT_KEY = 'glyphwalker.placement.v1';

export interface PlacementRecord {
  /** When it finished (ms since 1970). */
  at: number;
  /** One verdict per belt, White to Black. */
  belts: BeltVerdict[];
  /** Skills it raised. */
  raised: number;
}

const VERDICTS: readonly BeltVerdict[] = ['passed', 'failed', 'partial', 'untested'];

export function decodePlacement(raw: string | null): PlacementRecord | null {
  try {
    const o = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    if (o?.v !== 1 || typeof o.at !== 'number' || !Array.isArray(o.belts)) return null;
    const stored = o.belts as unknown[];
    const belts = BELTS.map((_, i) => (VERDICTS.includes(stored[i] as BeltVerdict) ? (stored[i] as BeltVerdict) : 'untested'));
    return { at: o.at, belts, raised: Math.max(0, Math.floor(Number(o.raised) || 0)) };
  } catch {
    return null;
  }
}

export function loadPlacement(): PlacementRecord | null {
  try {
    return decodePlacement(typeof localStorage !== 'undefined' ? localStorage.getItem(PLACEMENT_KEY) : null);
  } catch {
    return null;
  }
}

/** Apply a finished trial to the ledger and keep its record. Returns the stage changes it made. */
export function finishPlacement(attempts: readonly Attempt[], nowMs: number): { record: PlacementRecord; changes: Change[] } {
  const led = loadLedger();
  const changes = placeSkills(led, placedSkills(attempts), PLACEMENT_CAP, nowMs);
  saveLedger(led);
  const record: PlacementRecord = { at: nowMs, belts: beltResults(attempts).map((r) => r.verdict), raised: changes.length };
  try {
    localStorage.setItem(PLACEMENT_KEY, JSON.stringify({ v: 1, ...record }));
  } catch {
    /* playing without persistence is fine */
  }
  return { record, changes };
}
