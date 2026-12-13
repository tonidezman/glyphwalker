import { DIFFICULTIES, getDifficulty, rules, type Difficulty } from '../rules';
import { startKit, type NewSaveOptions } from '../rules/start';

export type Dir = 'up' | 'down' | 'left' | 'right';

export interface SaveData {
  version: 2;
  /** The adventure's difficulty, fixed when it starts. */
  difficulty: Difficulty;
  /** Where a defeated hero wakes (the last shrine visited), when the rules say so. */
  checkpoint?: { map: string; x: number; y: number };
  map: string;
  x: number;
  y: number;
  facing: Dir;
  hp: number; // in half hearts
  maxHp: number;
  runes: string[]; // world motions found (h j k l are innate)
  scrolls: string[]; // grimoire chapters learned
  chests: string[];
  bugs: string[]; // defeated bug ids
  flags: string[];
  /** Running tallies. `playMs`: active play time in this adventure, in ms (kept by the world, shown by the ending). */
  stats: { keys: number; battles: number; crits: number; steps: number; startedAt: number; playMs?: number };
  /**
   * The save's revision, set by every write (see writeSave). A copy older than the stored one (another tab
   * played on since this copy was loaded) is never written over it. Saves from before revisions have none.
   */
  rev?: number;
}

export const SAVE_KEY = 'glyphwalker.save.v2';
/** Saves from before difficulty modes: same shape, `version: 1`, played at what is now Medium. */
const SAVE_KEY_V1 = 'glyphwalker.save.v1';
const GOLF_KEY = 'glyphwalker.golf.v1';
/** Arena bests by difficulty. */
const ARENA_KEY = 'glyphwalker.arena.v2';
/** The single Arena best kept before modes existed; it counts as Medium's. */
const ARENA_KEY_V1 = 'glyphwalker.arena.v1';

function store(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function getItem(key: string): string | null {
  try {
    return store()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

const isDifficulty = (v: unknown): v is Difficulty => (DIFFICULTIES as readonly unknown[]).includes(v);

/** A save flag: the adventure began as "Vim is my home", so the world skips the newcomer's walking lessons. */
export const HOME_FLAG = 'kit:home';

/** A fresh adventure. `opts.familiarity` sets the runes and scrolls the hero starts with (default: none). */
export function newSave(difficulty: Difficulty = getDifficulty(), opts: NewSaveOptions = {}): SaveData {
  const hearts = rules(difficulty).world.startHearts;
  const kit = startKit(opts.familiarity);
  return {
    version: 2,
    difficulty,
    map: 'hamlet',
    x: -1,
    y: -1,
    facing: 'down',
    hp: hearts * 2,
    maxHp: hearts * 2,
    runes: kit.runes,
    scrolls: kit.scrolls,
    chests: [],
    bugs: [],
    flags: opts.familiarity === 'home' ? [HOME_FLAG] : [],
    stats: { keys: 0, battles: 0, crits: 0, steps: 0, startedAt: Date.now() },
  };
}

export function loadSave(): SaveData | null {
  try {
    const raw = getItem(SAVE_KEY);
    if (raw) {
      const d = JSON.parse(raw) as SaveData;
      if (d?.version !== 2) return null;
      if (!isDifficulty(d.difficulty)) d.difficulty = 'medium';
      return d;
    }
    const old = getItem(SAVE_KEY_V1);
    if (!old) return null;
    const v1 = JSON.parse(old) as Omit<SaveData, 'version' | 'difficulty'> & { version: number };
    return v1?.version === 1 ? { ...v1, version: 2, difficulty: 'medium' } : null;
  } catch {
    return null;
  }
}

/** The revision of the stored adventure (0 for one saved before revisions), or null when none is stored. */
export function storedRev(): number | null {
  try {
    const raw = getItem(SAVE_KEY);
    if (!raw) return null;
    const rev = (JSON.parse(raw) as { rev?: unknown }).rev;
    return typeof rev === 'number' && Number.isFinite(rev) ? rev : 0;
  } catch {
    return null;
  }
}

/**
 * Another tab saved this adventure (or began a new one) after `d` was loaded or last written: `d` is out of
 * date, and writing it would silently undo that tab's progress.
 */
export function isStale(d: SaveData): boolean {
  const stored = storedRev();
  return stored !== null && stored > (d.rev ?? 0);
}

let onStale: (() => void) | null = null;

/** `fn` hears every write refused as stale (the App puts a card up). */
export function whenStale(fn: (() => void) | null) {
  onStale = fn;
}

/**
 * Write the adventure and bump its revision. Refused (false, nothing written) when the stored adventure is newer
 * than `d` (see isStale); false too when storage is full or blocked.
 */
export function writeSave(d: SaveData): boolean {
  if (isStale(d)) {
    onStale?.();
    return false;
  }
  // a revision is a time, so a write made later in any tab outranks every copy loaded before it, even one of an
  // adventure begun since; it only ever grows, whatever the clock does
  d.rev = Math.max(Date.now(), (d.rev ?? 0) + 1, (storedRev() ?? 0) + 1);
  try {
    store()?.setItem(SAVE_KEY, JSON.stringify(d));
    return true;
  } catch {
    /* storage full or blocked: playing without persistence is fine */
    return false;
  }
}

/**
 * Watch for another tab writing the adventure that this tab is playing (`live()`, null when none is): `stale`
 * is called once its copy is out of date. Returns a function that stops watching.
 */
export function watchSave(live: () => SaveData | null, stale: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key !== null && e.key !== SAVE_KEY) return;
    const d = live();
    if (d && isStale(d)) stale();
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}

export function clearSave() {
  try {
    store()?.removeItem(SAVE_KEY);
    store()?.removeItem(SAVE_KEY_V1);
  } catch {
    /* ignore */
  }
}

/** Golf bests are global: they survive starting a new adventure. */
export function loadGolf(): Record<string, number> {
  try {
    return JSON.parse(store()?.getItem(GOLF_KEY) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}

export function recordGolf(holeId: string, keys: number): { best: number; improved: boolean } {
  const all = loadGolf();
  const prev = all[holeId];
  const improved = prev === undefined || keys < prev;
  if (improved) {
    all[holeId] = keys;
    try {
      store()?.setItem(GOLF_KEY, JSON.stringify(all));
    } catch {
      /* ignore */
    }
  }
  return { best: improved ? keys : prev, improved };
}

function arenaBests(): Partial<Record<Difficulty, number>> {
  const out: Partial<Record<Difficulty, number>> = {};
  try {
    const parsed: unknown = JSON.parse(getItem(ARENA_KEY) ?? '{}');
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) if (isDifficulty(k) && typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    }
  } catch {
    /* a damaged record starts over */
  }
  if (out.medium === undefined) {
    const old = Number(getItem(ARENA_KEY_V1) ?? 0) || 0;
    if (old > 0) out.medium = old;
  }
  return out;
}

/** The Arena best for a mode (default: the mode in effect). */
export function loadArenaBest(d: Difficulty = getDifficulty()): number {
  return arenaBests()[d] ?? 0;
}

/** Keeps `score` if it beats the mode's best; true when it did. */
export function recordArena(score: number, d: Difficulty = getDifficulty()): boolean {
  const all = arenaBests();
  if (!Number.isFinite(score) || score <= (all[d] ?? 0)) return false;
  all[d] = score;
  try {
    store()?.setItem(ARENA_KEY, JSON.stringify(all));
  } catch {
    /* ignore */
  }
  return true;
}
