import { rules, type GolfRules } from '../rules';
import { teeBests, type Bests } from './bests';
import { ruleHole, ruleRowId, type RuleCard, type RuleRow } from './club';
import { COURSES, HOLES, holeById, type Course, type Hole } from './holes';
import { medalFor, medalLine, meetsClear, type Medal } from './medals';

/** Best stroke count per scored id on one tee (see bests.ts). */
export type { Bests };
type ClearWith = GolfRules['clearWith'];

export function holeMedal(h: Hole, bests: Bests): Medal | null {
  const keys = bests[h.id];
  return keys === undefined ? null : medalFor(keys, medalLine(h));
}

export function holeCleared(h: Hole, bests: Bests, clearWith: ClearWith = rules().golf.clearWith): boolean {
  return meetsClear(holeMedal(h, bests), clearWith, medalLine(h));
}

/** For callers outside golf (a shrine counts as finished once its hole is cleared on the current tee). */
export function isHoleCleared(id: string, bests: Bests = teeBests(), clearWith: ClearWith = rules().golf.clearWith): boolean {
  const h = HOLES.find((x) => x.id === id);
  return h !== undefined && holeCleared(h, bests, clearWith);
}

/** Holes with a best on the tee these bests belong to (for "12 / 144 holes"). */
export function holesPlayed(bests: Bests = teeBests()): number {
  return HOLES.filter((h) => bests[h.id] !== undefined).length;
}

export function clearedCount(c: Course, bests: Bests, clearWith: ClearWith): number {
  return c.holes.filter((h) => holeCleared(h, bests, clearWith)).length;
}

export function courseCleared(c: Course, bests: Bests, clearWith: ClearWith): boolean {
  return clearedCount(c, bests, clearWith) === c.holes.length;
}

/** The adventure's lands set foot in (map ids), for the courses that follow one. */
export type Reached = ReadonlySet<string>;
const NOWHERE: Reached = new Set();

/**
 * Course 1 is always open; every other course opens once each hole of the course before it is cleared, and a course
 * that follows a land of the adventure (the Undertext's) also once that land is `reached`.
 */
export function courseOpen(i: number, bests: Bests, clearWith: ClearWith, reached: Reached = NOWHERE): boolean {
  const region = COURSES[i]?.region;
  return i <= 0 || (!!region && reached.has(region.map)) || courseCleared(COURSES[i - 1], bests, clearWith);
}

/** Holes in course order across the open courses (what :n and :N walk through). */
export function playableHoles(bests: Bests, clearWith: ClearWith, reached: Reached = NOWHERE): Hole[] {
  return COURSES.filter((_, i) => courseOpen(i, bests, clearWith, reached)).flatMap((c) => c.holes);
}

/* ---------- Club Rules ---------- */

/** A rule row opens once its hole is cleared the ordinary way. */
export function ruleRowOpen(row: RuleRow, bests: Bests, clearWith: ClearWith): boolean {
  return holeCleared(holeById(row.hole), bests, clearWith);
}

export function ruleRowMedal(card: RuleCard, row: RuleRow, bests: Bests): Medal | null {
  const keys = bests[ruleRowId(card, row)];
  return keys === undefined ? null : medalFor(keys, medalLine(ruleHole(card, row)));
}

export function ruleRowCleared(card: RuleCard, row: RuleRow, bests: Bests, clearWith: ClearWith): boolean {
  return meetsClear(ruleRowMedal(card, row, bests), clearWith, medalLine(ruleHole(card, row)));
}

/** The rows of a card that are open, as holes to play. */
export function playableRuleHoles(card: RuleCard, bests: Bests, clearWith: ClearWith): Hole[] {
  return card.rows.filter((r) => ruleRowOpen(r, bests, clearWith)).map((r) => ruleHole(card, r));
}

/**
 * Where `:n` (or the card's next, dir 1) and `:N` (dir -1) go from hole `id` in `list` (the playable holes): the
 * neighbour; past the last hole, the first one still to clear (a hole left behind in an earlier course) rather
 * than course 1's first, or null once every other one is cleared (the hole list then). Undefined: `id` is not in
 * the list.
 */
export function nextHole(list: readonly Hole[], id: string, dir: 1 | -1, cleared: (h: Hole) => boolean): Hole | null | undefined {
  const i = list.findIndex((h) => h.id === id);
  if (i < 0) return undefined;
  if (dir === 1 && i === list.length - 1) return list.find((h) => h.id !== id && !cleared(h)) ?? null;
  return list[(i + dir + list.length) % list.length];
}
