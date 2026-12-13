import type { Pos } from '../../vim';
import type { Snippet } from '../corpus';
import type { Rand } from '../rand';

/** One way to undo a fault, typed once the cursor stands where `at` allows. */
export interface Repair {
  /** Cheap filter: may the repair start from this cell? The navigator still replays every candidate. */
  at: (p: Pos) => boolean;
  /** Normal-mode keys, then text typed literally (Insert mode or the command line), then Normal-mode keys. */
  pre: string;
  text?: string;
  post?: string;
  /** Skills these keys exercise. */
  skills: readonly string[];
  /** A second step typed after this one, with its own navigation (yank here, put there). */
  then?: Repair;
  /** The Normal-mode command tokens, when `pre` or `post` also type text (seals check these instead). */
  commands?: readonly string[];
}

/**
 * A complete teaching solution chosen by the operator itself, for faults whose natural route is part of the
 * lesson (a search across a long file, a recorded macro): the forge only verifies it and looks for a shorter best.
 */
export interface Plan {
  cursor: Pos;
  /** The teaching solution, typed from `cursor`. */
  keys: string;
  /** Skills `keys` exercises. */
  skills: readonly string[];
  /** Other complete solutions from `cursor` (a :s, a block edit, a {count}G jump): the shortest valid one may become `best`. */
  alts?: readonly string[];
}

export interface Fault {
  text: string;
  target: string;
  prompt: string;
  /** The operator's inverse: the cheapest of these, after navigation, is the teaching solution. */
  repairs: Repair[];
  /** Other known fixes; only used to look for a shorter `best`. */
  shortcuts?: Repair[];
  /** Set by self-routed operators: start and teaching solution are fixed, `repairs` are ignored. */
  plan?: Plan;
}

/**
 * When a fix is taught, cumulative: 1 x r ~ i a A o O, 2 dw dd D J and the dot, 3 text objects, xp ddp,
 * 4 case operators, Ctrl-A, r<CR>, 5 :s, yank and put, I with the dot; Act II: 6 counted commands,
 * 7 the dot after n and ;, 8 search across long files, 9 macros, 10 registers; Act III: 11 Visual and block
 * selections, 12 line ranges with :d :m :t, 13 :s with patterns and groups, 14 :global, 15 :normal.
 */
export type Level = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15;

/** The skill an Act II or Act III enemy family drills; an operator in a family is dealt by that enemy's deck. */
export type Family = 'counts' | 'dot' | 'search' | 'macro' | 'register' | 'selection' | 'ranges' | 'substitution' | 'global' | 'normal';

export interface FaultOp {
  id: string;
  level: Level;
  /** Edit skills of the teaching fix (navigation skills are added per challenge). */
  skills: readonly string[];
  /** The fix starts on one particular cell, so routes end with an aimed motion (f t w e ...), not just a line change. */
  aims?: boolean;
  family?: Family;
  /** Where the operator finds its text: short snippets (default), the long files of 20-50 lines, or Act III's sheets. */
  source?: 'snippets' | 'files' | 'sheets';
  /** Corrupt a clean snippet so that a known key sequence repairs it, or null when the snippet does not fit. */
  apply(lines: readonly string[], r: Rand, from?: Snippet): Fault | null;
}

export const onRow = (row: number) => (p: Pos) => p.row === row;
export const atCell = (row: number, ...cols: number[]) => (p: Pos) => p.row === row && cols.includes(p.col);
export const inCols = (row: number, from: number, to: number) => (p: Pos) => p.row === row && p.col >= from && p.col <= to;
export const anywhere = () => true;
