/**
 * Adventure stats that outlive the adventure. Starting a new game wipes the save, so the last stats seen of
 * each adventure (told apart by when it started) are banked here and added to the current one's. Observed
 * whenever achievements are checked, which the title screen does before any new adventure begins.
 */
import type { SaveData } from '../core/save';
import { isRecord, readJson, writeJson } from './storage';

export const LIFETIME_KEY = 'glyphwalker.lifetime.v1';

export interface AdventureStats {
  battles: number;
  crits: number;
  steps: number;
  keys: number;
}

export interface Lifetime {
  /** Start time of the adventure last seen (0: none yet), and its stats as last seen. */
  at: number;
  last: AdventureStats;
  /** Every earlier adventure's stats, added up. */
  banked: AdventureStats;
  /** Adventures seen. */
  adventures: number;
}

const FIELDS: readonly (keyof AdventureStats)[] = ['battles', 'crits', 'steps', 'keys'];
const zero = (): AdventureStats => ({ battles: 0, crits: 0, steps: 0, keys: 0 });
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

function stats(v: unknown): AdventureStats {
  const s = zero();
  if (isRecord(v)) for (const f of FIELDS) s[f] = num(v[f]);
  return s;
}

const combine = (a: AdventureStats, b: AdventureStats, f: (x: number, y: number) => number): AdventureStats =>
  ({ battles: f(a.battles, b.battles), crits: f(a.crits, b.crits), steps: f(a.steps, b.steps), keys: f(a.keys, b.keys) });

export const blankLifetime = (): Lifetime => ({ at: 0, last: zero(), banked: zero(), adventures: 0 });

/** Fold the current save in (pure). A save from a different adventure banks the old one's last stats. */
export function observe(l: Lifetime, save: Pick<SaveData, 'stats'> | null): Lifetime {
  if (!save) return l;
  const cur = stats(save.stats);
  const at = num(save.stats.startedAt);
  if (at !== l.at) return { at, last: cur, banked: l.at ? combine(l.banked, l.last, (x, y) => x + y) : l.banked, adventures: l.adventures + 1 };
  return { ...l, last: combine(l.last, cur, Math.max) };
}

/** Every adventure's stats added up, the current one included. */
export const lifetimeTotals = (l: Lifetime): AdventureStats => combine(l.banked, l.last, (x, y) => x + y);

export function loadLifetime(): Lifetime {
  const o = readJson(LIFETIME_KEY);
  if (!isRecord(o) || o.v !== 1) return blankLifetime();
  return { at: num(o.at), last: stats(o.last), banked: stats(o.banked), adventures: num(o.adventures) };
}

export function saveLifetime(l: Lifetime): void {
  writeJson(LIFETIME_KEY, { v: 1, ...l });
}
