/**
 * Frozen pools: the Daily Kata's and the Gauntlet's content baked into versioned JSON (daily-v<N>.json,
 * run-v<N>.json) by generate.ts. Everything a kata or a run deals is chosen from a pool by seed, so a day or a
 * run code plays the same forever, whatever later happens to the forge, the decks or the golf holes.
 */
import type { Pos } from '../../vim';
import type { BugKind } from '../../world/logic';

/** One challenge or puzzle exactly as it was dealt when the pool was generated. */
export interface PoolItem {
  id: string;
  kind: 'edit' | 'reach';
  prompt: string;
  text: string;
  cursor: Pos;
  target?: string;
  goal?: Pos;
  solution: string;
  best?: string;
  skills?: string[];
  /** Where it came from: the forge, a hand-written bank, a golf hole, a generated reach. */
  src: 'forge' | 'bank' | 'golf' | 'reach';
  /** A golf hole's name. */
  name?: string;
}

/** One day's trio: item indexes, the forge levels of the warm-up and the main kata, and their titles. */
export interface DailyDay {
  w: number;
  m: number;
  s: number;
  lv: [number, number];
  t: [string, string];
}

export interface DailyPool {
  kind: 'daily';
  version: number;
  /** The UTC day of `days[0]`; later days cycle through `days`. */
  from: number;
  items: PoolItem[];
  days: DailyDay[];
}

/** A trial node's puzzle and the key policy it was verified under. */
export interface TrialEntry {
  policy: string;
  item: number;
}

/** Item indexes per use, for one quire. */
export interface QuirePool {
  /** Map layouts for the quire (see map.ts encodeAct). */
  layouts: string[];
  /** Each enemy's duels, as its own deck dealt them. */
  decks: Partial<Record<BugKind, number[]>>;
  /** Forged at the quire's level around assorted denied keys: what a deck falls back on under blots. */
  spare: number[];
  /** Puzzle nodes: forged edits, reaches and golf holes. */
  edits: number[];
  reaches: number[];
  holes: number[];
  trials: TrialEntry[];
}

export interface RunPool {
  kind: 'run';
  version: number;
  /** The glosses and blots this version offers, in offer order. */
  glosses: string[];
  blots: string[];
  /** Titles for puzzle and trial nodes. */
  titles: string[];
  items: PoolItem[];
  quires: QuirePool[];
  /** Fallbacks no blot can make unplayable (only keys no blot denies). */
  safe: number[];
}
