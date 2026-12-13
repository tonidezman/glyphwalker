/**
 * Everything the Profile and the achievements read, gathered from the game's own stores in one snapshot.
 * Derivations take a Stores, so tests build one from fixtures; readStores() reads localStorage through each
 * store's own loader. Nothing here writes.
 */
import { loadArenaBest, loadSave, type SaveData } from '../core/save';
import { TEES, teeBests } from '../golf/bests';
import { dayOf, liveStreak, loadDaily as loadGolfDaily } from '../golf/daily';
import { loadKatas, type KataBook } from '../learn/kata';
import { loadLedger, type Ledger } from '../learn/ledger';
import { loadPlacement, type PlacementRecord } from '../learn/placement';
import { loadTally, type Tally } from '../learn/tally';
import { loadBook, type DailyBook } from '../modes/daily/record';
import { loadHistory, type RunRecord } from '../modes/gauntlet/history';
import { DIFFICULTIES, type Difficulty } from '../rules';
import { loadClock, type PlayClock } from './clock';
import { loadLifetime, observe, type Lifetime } from './lifetime';

export interface Stores {
  /** The moment of the snapshot (ms since 1970). */
  now: number;
  /** The adventure in progress, if any. */
  save: SaveData | null;
  /** Adventure stats banked across adventures, the current save already folded in. */
  lifetime: Lifetime;
  clock: PlayClock;
  /** Best strokes per golf hole over every tee (medal lines are the same on every tee). */
  golf: Readonly<Record<string, number>>;
  /** The Daily hole's streak: the one alive now, and the longest. */
  golfDaily: { streak: number; longest: number };
  /** Arena bests by difficulty. */
  arena: Partial<Record<Difficulty, number>>;
  daily: DailyBook;
  /** Finished Gauntlet runs, newest first (the last twenty). */
  runs: readonly RunRecord[];
  ledger: Ledger;
  tally: Tally;
  katas: KataBook;
  placement: PlacementRecord | null;
}

/** Best strokes per hole across every tee's table. */
export function bestAcrossTees(tables: readonly Readonly<Record<string, number>>[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of tables) for (const [id, n] of Object.entries(t)) if (out[id] === undefined || n < out[id]) out[id] = n;
  return out;
}

/** The Daily hole's streak as it stands on the local day of `now`. */
function golfStreak(now: number): { streak: number; longest: number } {
  const s = loadGolfDaily();
  return { streak: liveStreak(s, dayOf(new Date(now))), longest: s.longest };
}

export function readStores(now = Date.now()): Stores {
  const save = loadSave();
  const arena: Partial<Record<Difficulty, number>> = {};
  for (const d of DIFFICULTIES) {
    const best = loadArenaBest(d);
    if (best > 0) arena[d] = best;
  }
  return {
    now,
    save,
    lifetime: observe(loadLifetime(), save),
    clock: loadClock(),
    golf: bestAcrossTees(TEES.map((t) => teeBests(t))),
    golfDaily: golfStreak(now),
    arena,
    daily: loadBook(),
    runs: loadHistory(),
    ledger: loadLedger(),
    tally: loadTally(),
    katas: loadKatas(),
    placement: loadPlacement(),
  };
}
