/**
 * The Forge: endless, verified edit challenges.
 *
 * CONTRACT (owned by the forge lane; other lanes may only call these functions):
 * - deterministic: the same request always yields the same challenge;
 * - every challenge's `solution` (and `best`, when present) replays through the Vim engine to the target;
 * - never uses Math.random or Date.
 *
 * How: a clean snippet from the corpus is corrupted by one fault operator (src/forge/ops) that knows its
 * inverse; the navigator adds the motions a competent user types to reach the fault; the prover looks for
 * a strictly shorter `best`. Act II families (counted commands, the dot, search, macros, registers) route
 * themselves where the route is the lesson (a search across a long file, a recorded macro), and so do all of
 * Act III's (Visual blocks, :d :m :t ranges, :s with groups, :g, :normal), which corrupt their own sheets.
 * Ids are versioned, `forge@2:<operator>:<seed>` (see ids.ts).
 */
import type { Challenge } from '../battle/challenges';
import { forge, forgeOp } from './forge';
import { parseForgeId, FORGE_VERSION } from './ids';
import { opById, type Family, type Level } from './ops';

export type { Family, Level } from './ops';
export { FORGE_VERSION, parseForgeId } from './ids';
export { motionsOf } from './nav';

export interface ForgeRequest {
  seed: number;
  /**
   * Which fixes may appear, cumulative, with the named level dealt most often (default 15, everything):
   * 1 single commands: x r ~ i a A o O (the beetle tier); 2 dw dd D J and repeats with the dot (wraith);
   * 3 text objects, xp, ddp (golem); 4 case operators, Ctrl-A/Ctrl-X, r<CR>; 5 :s, yank and put, I with the dot;
   * Act II: 6 counted commands (4dd 3J c3w 5>>); 7 the dot after n and ; ; 8 search across long files;
   * 9 macros; 10 registers. Act III: 11 Visual and block selections; 12 line ranges (:d :m :t); 13 :s with
   * patterns and groups; 14 :global; 15 :normal over ranges. Navigation in the teaching solution grows with it:
   * 1 h j k l w b e 0 $ and small counts; 2 adds W B E ge ^ gg G; 3 and up add f t F T and ;.
   * `best` keeps to the tools the level has taught, and to those the teaching solution types: a register round at
   * 10 gets no `:g` best (14), a j. repeat below 11 no Visual block.
   */
  level?: Level;
  /** Only produce challenges whose teaching solution exercises one of these skills (see Challenge.skills). */
  skills?: readonly string[];
  /** Key tokens the solution must not use (an enemy's seal). Text typed in Insert mode is not affected. */
  deny?: readonly string[];
  /**
   * Only operators of these families (an enemy's own skill): Act II counts, dot, search, macro, register;
   * Act III selection, ranges, substitution, global, normal.
   */
  families?: readonly Family[];
  /**
   * The motions the teaching solution may type (an adventure's runes: no `$` before the Line Dash). Its route
   * never takes a motion this refuses, and a fix that needs one is not dealt; `best` is not limited.
   */
  motions?: (motion: string) => boolean;
}

/** The level that introduces each family (the dot family also deals the Act I `j.` repeats). */
export const FAMILY_LEVEL: Readonly<Record<Family, Level>> = {
  counts: 6, dot: 7, search: 8, macro: 9, register: 10,
  selection: 11, ranges: 12, substitution: 13, global: 14, normal: 15,
};

/** One generated edit challenge, or null when nothing fits the request. */
export function forgeChallenge(req: ForgeRequest): Challenge | null {
  return forge(req)?.challenge ?? null;
}

/**
 * The challenge a stored forge id names, rebuilt with the same request options it was forged with (level and
 * seal shape the teaching route). Null for ids of another forge version, unknown operators, or bank ids.
 */
export function reforge(id: string, req: Omit<ForgeRequest, 'seed'> = {}): Challenge | null {
  const p = parseForgeId(id);
  const op = p && p.version === FORGE_VERSION ? opById(p.op) : undefined;
  return op && p ? (forgeOp(op, p.seed, req, p.attempt)?.challenge ?? null) : null;
}
