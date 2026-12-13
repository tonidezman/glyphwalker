import { loadGolf, recordGolf } from '../core/save';
import { rules, type GolfRules } from '../rules';

export type Tee = GolfRules['tee'];

export const TEES: readonly Tee[] = ['Caddie', 'Club', 'Pro', 'Iron'];

/** Best stroke count per scored id (a hole id, or a Club Rules row id) on one tee. */
export type Bests = Readonly<Record<string, number>>;

type Store = Partial<Record<Tee, Record<string, number>>>;

/** Bests kept per tee. The single table kept before tees had their own (`glyphwalker.golf.v1`) counts as the Club tee's. */
const KEY = 'glyphwalker.golf.tees.v1';

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

const isTee = (t: string): t is Tee => (TEES as readonly string[]).includes(t);

function scores(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (raw && typeof raw === 'object') {
    for (const [id, n] of Object.entries(raw)) if (typeof n === 'number' && Number.isFinite(n) && n >= 0) out[id] = n;
  }
  return out;
}

function readStore(): Store {
  const out: Store = {};
  try {
    const parsed: unknown = JSON.parse(storage()?.getItem(KEY) ?? '{}');
    if (parsed && typeof parsed === 'object') {
      for (const [tee, table] of Object.entries(parsed)) if (isTee(tee)) out[tee] = scores(table);
    }
  } catch {
    /* a broken store reads as empty */
  }
  return out;
}

/** The bests of one tee (the current one by default). */
export function teeBests(tee: Tee = rules().golf.tee): Bests {
  const own = readStore()[tee] ?? {};
  if (tee !== 'Club') return own;
  const out = scores(loadGolf());
  for (const [id, n] of Object.entries(own)) if (out[id] === undefined || n < out[id]) out[id] = n;
  return out;
}

/**
 * Record a finished run. `legacy` also keeps the pre-tee table in step on the Club tee: the title, the ending
 * and the world's shrines still read that one, and it only ever holds Club scores.
 */
export function recordBest(tee: Tee, id: string, strokes: number, legacy = false): { best: number; improved: boolean } {
  const prev = teeBests(tee)[id];
  const improved = prev === undefined || strokes < prev;
  if (improved) {
    const store = readStore();
    (store[tee] ??= {})[id] = strokes;
    try {
      storage()?.setItem(KEY, JSON.stringify(store));
    } catch {
      /* playing without persistence is fine */
    }
    if (legacy && tee === 'Club') recordGolf(id, strokes);
  }
  return { best: prev === undefined || improved ? strokes : prev, improved };
}
