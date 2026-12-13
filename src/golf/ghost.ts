import { parseKeys } from '../vim';
import type { Tee } from './bests';

/**
 * The keys of your best run on each hole and tee: once a hole is solved, its screen shows them as a ghost to race.
 * Runs are kept in Vim key notation, oldest dropped first once the table outgrows GHOST_CAP.
 */
const KEY = 'glyphwalker.golf.ghosts.v1';

/** Characters of stored JSON, about 100 kB. */
export const GHOST_CAP = 100_000;
/** Longer runs are not worth a ghost (a best that long is not a route anyone wants to replay). */
export const GHOST_MAX_KEYS = 300;

interface Store {
  /** Bumped on every write, so the oldest run is the one with the lowest stamp. */
  seq: number;
  runs: Record<string, [stamp: number, keys: string]>;
}

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function read(): Store {
  const out: Store = { seq: 0, runs: {} };
  try {
    const parsed = JSON.parse(storage()?.getItem(KEY) ?? '{}') as Partial<Store>;
    if (typeof parsed.seq === 'number') out.seq = parsed.seq;
    for (const [k, v] of Object.entries(parsed.runs ?? {})) {
      if (Array.isArray(v) && typeof v[0] === 'number' && typeof v[1] === 'string') out.runs[k] = [v[0], v[1]];
    }
  } catch {
    /* a broken table reads as empty */
  }
  return out;
}

const slot = (tee: Tee, id: string) => `${tee}|${id}`;

/** Key tokens as notation that parseKeys reads back exactly: a typed `<` becomes `<lt>`. */
export function encodeRun(keys: readonly string[]): string {
  return keys.map((k) => (k === '<' ? '<lt>' : k)).join('');
}

export function decodeRun(s: string): string[] {
  return parseKeys(s);
}

export function loadGhost(tee: Tee, id: string): string[] | null {
  const run = read().runs[slot(tee, id)];
  return run ? decodeRun(run[1]) : null;
}

/** Drop the oldest runs until the table fits `cap` characters of JSON. */
function trimRuns(s: Store, cap: number): void {
  let size = JSON.stringify(s).length;
  const oldest = Object.entries(s.runs).sort((a, b) => a[1][0] - b[1][0]);
  for (const [k, v] of oldest) {
    if (size <= cap) break;
    // `"k":[stamp,"keys"],`
    size -= JSON.stringify(k).length + JSON.stringify(v).length + 2;
    delete s.runs[k];
  }
}

/** Keep `keys` as the ghost of `id` on `tee`. */
export function saveGhost(tee: Tee, id: string, keys: readonly string[], cap = GHOST_CAP): void {
  if (!keys.length || keys.length > GHOST_MAX_KEYS) return;
  const s = read();
  s.seq++;
  s.runs[slot(tee, id)] = [s.seq, encodeRun(keys)];
  trimRuns(s, cap);
  try {
    storage()?.setItem(KEY, JSON.stringify(s));
  } catch {
    /* playing without persistence is fine */
  }
}

/** Characters the ghost table takes in storage. */
export function ghostBytes(): number {
  return storage()?.getItem(KEY)?.length ?? 0;
}
